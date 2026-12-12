import os
import json
import sqlite3
from datetime import datetime
from contextlib import contextmanager
from typing import List

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

app = FastAPI(title="AI Shop Manager Pro API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = "shop_manager.db"
ai_client = genai.Client(api_key=os.getenv("GEMINI_API_KEY", ""))


@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def init_db():
    with get_db() as conn:
        cur = conn.cursor()
        cur.executescript("""
        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL
        );
        CREATE TABLE IF NOT EXISTS suppliers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            contact TEXT,
            email TEXT
        );
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sku TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            category TEXT DEFAULT 'General',
            cost_price REAL NOT NULL DEFAULT 0,
            sell_price REAL NOT NULL DEFAULT 0,
            stock INTEGER NOT NULL DEFAULT 0,
            min_stock INTEGER NOT NULL DEFAULT 5
        );
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT,
            total_spent REAL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS invoices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_name TEXT DEFAULT 'Walk-in Customer',
            subtotal REAL NOT NULL,
            tax REAL NOT NULL,
            total REAL NOT NULL,
            items_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """)
        if cur.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
            cur.executemany(
                "INSERT INTO products (sku, name, category, cost_price, sell_price, stock, min_stock) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("SKU-101", "Wireless Mechanical Keyboard", "Electronics", 45.0, 79.99, 4, 8),
                    ("SKU-102", "USB-C 65W GaN Charger", "Accessories", 18.0, 34.99, 22, 10),
                    ("SKU-103", "Ergonomic Laptop Stand", "Office", 20.0, 42.00, 3, 6),
                    ("SKU-104", "Noise Cancelling Earbuds", "Audio", 35.0, 69.99, 15, 5),
                ],
            )
            cur.executemany(
                "INSERT INTO suppliers (name, contact, email) VALUES (?, ?, ?)",
                [
                    ("Apex Tech Distributors", "+91-9876543210", "orders@apextech.example.com"),
                    ("Global Office Supplies", "+91-9123456780", "sales@globaloffice.example.com"),
                ],
            )
            cur.executemany(
                "INSERT INTO customers (name, phone, total_spent) VALUES (?, ?, ?)",
                [
                    ("Aarav Sharma", "+91-9988776655", 249.97),
                    ("Priya Verma", "+91-9871234560", 142.00),
                ],
            )
        conn.commit()


init_db()


class ProductIn(BaseModel):
    sku: str
    name: str
    category: str = "General"
    cost_price: float = Field(ge=0)
    sell_price: float = Field(gt=0)
    stock: int = Field(ge=0)
    min_stock: int = Field(default=5, ge=0)


class CartItem(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class CheckoutIn(BaseModel):
    customer_name: str = "Walk-in Customer"
    tax_rate: float = Field(default=0.18, ge=0, le=1)
    items: List[CartItem]


class CopilotQuery(BaseModel):
    prompt: str


@app.get("/api/dashboard")
def get_dashboard():
    with get_db() as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products").fetchall()]
        invoices = [dict(r) for r in conn.execute("SELECT * FROM invoices ORDER BY id DESC LIMIT 10").fetchall()]
        total_revenue = conn.execute("SELECT COALESCE(SUM(total), 0) FROM invoices").fetchone()[0]
        low_stock = [p for p in products if p["stock"] <= p["min_stock"]]
        inventory_value = sum(p["cost_price"] * p["stock"] for p in products)

        return {
            "metrics": {
                "total_revenue": round(total_revenue, 2),
                "total_products": len(products),
                "low_stock_count": len(low_stock),
                "inventory_value": round(inventory_value, 2),
            },
            "low_stock_items": low_stock,
            "recent_invoices": invoices,
        }


@app.get("/api/products")
def list_products():
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY id DESC").fetchall()]


@app.post("/api/products")
def create_product(item: ProductIn):
    with get_db() as conn:
        try:
            cur = conn.execute(
                """INSERT INTO products (sku, name, category, cost_price, sell_price, stock, min_stock)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (item.sku, item.name, item.category, item.cost_price, item.sell_price, item.stock, item.min_stock),
            )
            conn.commit()
            return {"id": cur.lastrowid, **item.model_dump()}
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=400, detail=f"SKU '{item.sku}' already exists.")


@app.post("/api/checkout")
def process_checkout(payload: CheckoutIn):
    if not payload.items:
        raise HTTPException(status_code=400, detail="Cart cannot be empty.")

    with get_db() as conn:
        cur = conn.cursor()
        try:
            cur.execute("BEGIN IMMEDIATE")
            subtotal = 0.0
            line_items = []

            for entry in payload.items:
                row = cur.execute("SELECT * FROM products WHERE id = ?", (entry.product_id,)).fetchone()
                if not row:
                    raise HTTPException(status_code=404, detail=f"Product ID {entry.product_id} not found.")
                if row["stock"] < entry.quantity:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Insufficient stock for {row['name']} (Available: {row['stock']}).",
                    )

                line_total = round(row["sell_price"] * entry.quantity, 2)
                subtotal += line_total
                line_items.append({
                    "product_id": row["id"],
                    "name": row["name"],
                    "qty": entry.quantity,
                    "unit_price": row["sell_price"],
                    "line_total": line_total,
                })

                cur.execute("UPDATE products SET stock = stock - ? WHERE id = ?", (entry.quantity, row["id"]))

            subtotal = round(subtotal, 2)
            tax = round(subtotal * payload.tax_rate, 2)
            total = round(subtotal + tax, 2)
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

            cur.execute(
                """INSERT INTO invoices (customer_name, subtotal, tax, total, items_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (payload.customer_name, subtotal, tax, total, json.dumps(line_items), now),
            )
            invoice_id = cur.lastrowid
            conn.commit()
            return {
                "invoice_id": invoice_id,
                "customer_name": payload.customer_name,
                "subtotal": subtotal,
                "tax": tax,
                "total": total,
                "items": line_items,
                "created_at": now,
            }
        except Exception as e:
            conn.rollback()
            if isinstance(e, HTTPException):
                raise e
            raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/crm")
def get_crm():
    with get_db() as conn:
        customers = [dict(r) for r in conn.execute("SELECT * FROM customers").fetchall()]
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers").fetchall()]
        return {"customers": customers, "suppliers": suppliers}


@app.post("/api/ai/copilot")
def ai_shop_copilot(query: CopilotQuery):
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY not configured in backend/.env")

    with get_db() as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products").fetchall()]
        invoices = [dict(r) for r in conn.execute("SELECT * FROM invoices ORDER BY id DESC LIMIT 20").fetchall()]
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers").fetchall()]

    context = json.dumps({"products": products, "recent_invoices": invoices, "suppliers": suppliers})
    system_instruction = (
        "You are an AI Retail Operations Copilot embedded in a Shop Management System. "
        "Use the provided live store JSON data to answer accurately, calculate profit margins, "
        "spot reorder risks, or draft professional supplier emails/customer messages. Keep answers actionable."
    )

    response = ai_client.models.generate_content(
        model="gemini-2.5-flash",
        contents=f"Store Data:\n{context}\n\nOwner Request: {query.prompt}",
        config=types.GenerateContentConfig(system_instruction=system_instruction),
    )
    return {"reply": response.text}


@app.post("/api/ai/auto-reorder")
def ai_auto_reorder():
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY not configured in backend/.env")

    with get_db() as conn:
        low_stock = [dict(r) for r in conn.execute("SELECT * FROM products WHERE stock <= min_stock").fetchall()]
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers").fetchall()]

    if not low_stock:
        return {"status": "healthy", "draft_po": "All inventory items are above minimum thresholds."}

    prompt = (
        f"Generate a ready-to-send Purchase Order email for these low-stock items: {json.dumps(low_stock)}. "
        f"Recommend order quantities (at least 3x min_stock) and estimate wholesale cost using cost_price. "
        f"Available suppliers: {json.dumps(suppliers)}."
    )
    response = ai_client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
    return {"status": "action_required", "items_flagged": len(low_stock), "draft_po": response.text}


@app.post("/api/ai/scan-invoice")
async def ai_scan_supplier_invoice(file: UploadFile = File(...)):
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY not configured in backend/.env")

    image_bytes = await file.read()
    prompt = (
        "Extract all retail products from this supplier bill/receipt. "
        "Return ONLY valid JSON array of objects with keys: "
        "sku (generate SKU-XXX if missing), name, category, cost_price (number), sell_price (estimate 1.4x cost), stock (integer quantity)."
    )
    response = ai_client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=file.content_type or "image/jpeg"),
            prompt,
        ],
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    return {"extracted_products": json.loads(response.text)}
