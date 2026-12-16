import os
import re
import json
import sqlite3
from pathlib import Path
from datetime import datetime
from contextlib import contextmanager
from typing import List, Optional

from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from google import genai
from google.genai import types

BASE_DIR = Path(__file__).resolve().parent
# Load backend/.env no matter which folder uvicorn is started from.
load_dotenv(BASE_DIR / ".env")

app = FastAPI(title="AI Shop Manager Pro API", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # "*" origins + credentials is rejected by browsers
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = os.getenv("SHOP_DB_PATH", str(BASE_DIR / "shop_manager.db"))

# --------------------------------------------------------------------------- #
# AI helpers
# --------------------------------------------------------------------------- #
# gemini-2.5-flash is now only served to accounts that already used it, which is
# why the AI features stopped working. We try newer models first and fall back.
# Override in backend/.env with e.g.  GEMINI_MODEL=gemini-3.8-flash,gemini-3.6-flash
DEFAULT_MODELS = "gemini-3.8-flash,gemini-3.6-flash,gemini-2.5-flash"


def _model_chain() -> List[str]:
    raw = os.getenv("GEMINI_MODEL") or DEFAULT_MODELS
    return [m.strip() for m in raw.split(",") if m.strip()]


def _get_client() -> genai.Client:
    key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not key:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not set. Add it to backend/.env and restart the server.",
        )
    return genai.Client(api_key=key)


def generate(contents, config: Optional[types.GenerateContentConfig] = None) -> str:
    """Call Gemini, trying each configured model until one works.

    Always raises HTTPException with a readable message (never a bare 500),
    so the app can show the real reason to the user.
    """
    client = _get_client()
    errors = []
    for model in _model_chain():
        try:
            response = client.models.generate_content(model=model, contents=contents, config=config)
            text = response.text
            if text and text.strip():
                return text
            errors.append(f"{model}: empty response (possibly blocked by safety filters)")
        except Exception as exc:  # google.genai raises errors.APIError subclasses
            code = getattr(exc, "code", None)
            msg = getattr(exc, "message", None) or str(exc)
            errors.append(f"{model}: {code or ''} {msg}".strip())
            if code == 429:
                # Quota/rate limit: other models share it, report it clearly.
                raise HTTPException(status_code=429, detail=f"Gemini rate limit/quota reached. {msg}")
    raise HTTPException(status_code=502, detail="AI request failed. " + " | ".join(errors))


# --------------------------------------------------------------------------- #
# Database
# --------------------------------------------------------------------------- #
@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def _columns(conn, table: str) -> List[str]:
    return [r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()]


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

        # --- Lightweight migrations so your existing shop_manager.db keeps working ---
        supplier_cols = _columns(conn, "suppliers")
        for col in ("address", "notes", "created_at"):
            if col not in supplier_cols:
                cur.execute(f"ALTER TABLE suppliers ADD COLUMN {col} TEXT")
        if "supplier_id" not in _columns(conn, "products"):
            cur.execute("ALTER TABLE products ADD COLUMN supplier_id INTEGER")
        customer_cols = _columns(conn, "customers")
        for col in ("email", "address", "notes", "created_at"):
            if col not in customer_cols:
                cur.execute(f"ALTER TABLE customers ADD COLUMN {col} TEXT")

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
        cur.execute("UPDATE suppliers SET created_at = ? WHERE created_at IS NULL", (_now(),))
        cur.execute("UPDATE customers SET created_at = ? WHERE created_at IS NULL", (_now(),))
        conn.commit()


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


init_db()


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #
class ProductIn(BaseModel):
    sku: str
    name: str
    category: str = "General"
    cost_price: float = Field(ge=0)
    sell_price: float = Field(gt=0)
    stock: int = Field(ge=0)
    min_stock: int = Field(default=5, ge=0)
    supplier_id: Optional[int] = None


class ProductUpdate(BaseModel):
    sku: Optional[str] = None
    name: Optional[str] = None
    category: Optional[str] = None
    cost_price: Optional[float] = Field(default=None, ge=0)
    sell_price: Optional[float] = Field(default=None, gt=0)
    stock: Optional[int] = Field(default=None, ge=0)
    min_stock: Optional[int] = Field(default=None, ge=0)
    # send supplier_id: null to unlink; omit the key to leave it unchanged
    supplier_id: Optional[int] = None


class StockAdjustIn(BaseModel):
    delta: Optional[int] = None
    stock: Optional[int] = Field(default=None, ge=0)


class SupplierIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    contact: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None


class CartItem(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class CheckoutIn(BaseModel):
    customer_name: str = "Walk-in Customer"
    tax_rate: float = Field(default=0.18, ge=0, le=1)
    items: List[CartItem]


class CopilotQuery(BaseModel):
    prompt: str


# --------------------------------------------------------------------------- #
# Dashboard / products
# --------------------------------------------------------------------------- #
@app.get("/api/dashboard")
def get_dashboard():
    with get_db() as conn:
        products = [dict(r) for r in conn.execute("SELECT * FROM products").fetchall()]
        invoices = [dict(r) for r in conn.execute("SELECT * FROM invoices ORDER BY id DESC LIMIT 10").fetchall()]
        total_revenue = conn.execute("SELECT COALESCE(SUM(total), 0) FROM invoices").fetchone()[0]
        low_stock = [p for p in products if p["stock"] <= p["min_stock"]]
        inventory_value = sum(p["cost_price"] * p["stock"] for p in products)
        supplier_count = conn.execute("SELECT COUNT(*) FROM suppliers").fetchone()[0]

        return {
            "metrics": {
                "total_revenue": round(total_revenue, 2),
                "total_products": len(products),
                "low_stock_count": len(low_stock),
                "inventory_value": round(inventory_value, 2),
                "supplier_count": supplier_count,
            },
            "low_stock_items": low_stock,
            "recent_invoices": invoices,
        }


_PRODUCT_SELECT = """
    SELECT p.*, s.name AS supplier_name
    FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
"""


def _check_supplier(conn, supplier_id: Optional[int]):
    if supplier_id is None:
        return
    if not conn.execute("SELECT 1 FROM suppliers WHERE id = ?", (supplier_id,)).fetchone():
        raise HTTPException(status_code=404, detail=f"Supplier ID {supplier_id} not found.")


@app.get("/api/products")
def list_products():
    with get_db() as conn:
        return [dict(r) for r in conn.execute(_PRODUCT_SELECT + " ORDER BY p.id DESC").fetchall()]


@app.post("/api/products")
def create_product(item: ProductIn):
    sku = item.sku.strip()
    name = item.name.strip()
    category = item.category.strip() or "General"
    if not sku:
        raise HTTPException(status_code=400, detail="SKU is required.")
    if not name:
        raise HTTPException(status_code=400, detail="Product name is required.")
    with get_db() as conn:
        _check_supplier(conn, item.supplier_id)
        try:
            cur = conn.execute(
                """INSERT INTO products (sku, name, category, cost_price, sell_price, stock, min_stock, supplier_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (sku, name, category, item.cost_price, item.sell_price,
                 item.stock, item.min_stock, item.supplier_id),
            )
            conn.commit()
            return dict(conn.execute(_PRODUCT_SELECT + " WHERE p.id = ?", (cur.lastrowid,)).fetchone())
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=400, detail=f"SKU '{sku}' already exists.")


@app.patch("/api/products/{product_id}")
def update_product(product_id: int, patch: ProductUpdate):
    # model_fields_set lets a client explicitly send supplier_id: null to unlink.
    changes = {k: getattr(patch, k) for k in patch.model_fields_set}
    if not changes:
        raise HTTPException(status_code=400, detail="No fields to update.")
    if "sku" in changes:
        changes["sku"] = (changes["sku"] or "").strip()
        if not changes["sku"]:
            raise HTTPException(status_code=400, detail="SKU cannot be empty.")
    if "name" in changes:
        changes["name"] = (changes["name"] or "").strip()
        if not changes["name"]:
            raise HTTPException(status_code=400, detail="Product name cannot be empty.")
    if "category" in changes:
        changes["category"] = (changes["category"] or "").strip() or "General"
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM products WHERE id = ?", (product_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Product not found.")
        if "supplier_id" in changes:
            _check_supplier(conn, changes["supplier_id"])
        sets = ", ".join(f"{k} = ?" for k in changes)  # keys come from the schema, not the client
        try:
            conn.execute(f"UPDATE products SET {sets} WHERE id = ?", (*changes.values(), product_id))
            conn.commit()
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=400, detail=f"SKU '{changes.get('sku')}' already exists.")
        return dict(conn.execute(_PRODUCT_SELECT + " WHERE p.id = ?", (product_id,)).fetchone())


@app.post("/api/products/{product_id}/stock")
def adjust_product_stock(product_id: int, body: StockAdjustIn):
    """Atomically add/subtract stock (delta) or set an exact stock level (e.g., 0 to empty)."""
    if (body.delta is None) == (body.stock is None):
        raise HTTPException(status_code=400, detail="Provide exactly one of 'delta' or 'stock'.")
    with get_db() as conn:
        cur = conn.cursor()
        try:
            cur.execute("BEGIN IMMEDIATE")
            row = cur.execute("SELECT stock FROM products WHERE id = ?", (product_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Product not found.")
            new_stock = body.stock if body.stock is not None else row["stock"] + body.delta
            if new_stock < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock cannot be negative (current: {row['stock']}).",
                )
            cur.execute("UPDATE products SET stock = ? WHERE id = ?", (new_stock, product_id))
            conn.commit()
            return dict(conn.execute(_PRODUCT_SELECT + " WHERE p.id = ?", (product_id,)).fetchone())
        except Exception as e:
            conn.rollback()
            if isinstance(e, HTTPException):
                raise e
            raise HTTPException(status_code=500, detail=str(e))


# --------------------------------------------------------------------------- #
# Checkout
# --------------------------------------------------------------------------- #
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
            now = _now()

            cur.execute(
                """INSERT INTO invoices (customer_name, subtotal, tax, total, items_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (payload.customer_name, subtotal, tax, total, json.dumps(line_items), now),
            )
            invoice_id = cur.lastrowid
            # Add the sale to a saved customer's lifetime spend (matched by name, ignoring case).
            cur.execute(
                "UPDATE customers SET total_spent = ROUND(COALESCE(total_spent, 0) + ?, 2) WHERE name = ? COLLATE NOCASE",
                (total, payload.customer_name.strip()),
            )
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


# --------------------------------------------------------------------------- #
# CRM + Vendors (suppliers) - full read / write
# --------------------------------------------------------------------------- #
@app.get("/api/crm")
def get_crm():
    with get_db() as conn:
        customers = [dict(r) for r in conn.execute("SELECT * FROM customers").fetchall()]
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers").fetchall()]
        return {"customers": customers, "suppliers": suppliers}


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_party(model: BaseModel, label: str) -> dict:
    """Trim text fields, turn blanks into NULL, validate name + email (shared by vendors and customers)."""
    data = {k: (v.strip() if isinstance(v, str) else v) for k, v in model.model_dump().items()}
    data = {k: (v or None) if k != "name" else v for k, v in data.items()}
    if not data["name"]:
        raise HTTPException(status_code=400, detail=f"{label} name is required.")
    if data.get("email") and not _EMAIL_RE.match(data["email"]):
        raise HTTPException(status_code=400, detail=f"'{data['email']}' is not a valid email address.")
    return data


def _clean_supplier(s: SupplierIn) -> dict:
    return _clean_party(s, "Vendor")


_SUPPLIER_SELECT = """
    SELECT s.*,
           (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id) AS product_count,
           (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id AND p.stock <= p.min_stock) AS low_stock_count
    FROM suppliers s
"""


@app.get("/api/suppliers")
def list_suppliers(q: Optional[str] = None):
    with get_db() as conn:
        if q and q.strip():
            like = f"%{q.strip()}%"
            rows = conn.execute(
                _SUPPLIER_SELECT + " WHERE s.name LIKE ? OR s.contact LIKE ? OR s.email LIKE ? ORDER BY s.name",
                (like, like, like),
            ).fetchall()
        else:
            rows = conn.execute(_SUPPLIER_SELECT + " ORDER BY s.name").fetchall()
        return [dict(r) for r in rows]


@app.get("/api/suppliers/{supplier_id}")
def get_supplier(supplier_id: int):
    with get_db() as conn:
        row = conn.execute(_SUPPLIER_SELECT + " WHERE s.id = ?", (supplier_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Vendor not found.")
        products = [dict(r) for r in conn.execute(
            "SELECT id, sku, name, category, stock, min_stock, cost_price, sell_price, supplier_id FROM products WHERE supplier_id = ? ORDER BY name",
            (supplier_id,),
        ).fetchall()]
        return {**dict(row), "products": products}


@app.post("/api/suppliers", status_code=201)
def create_supplier(item: SupplierIn):
    data = _clean_supplier(item)
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO suppliers (name, contact, email, address, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (data["name"], data["contact"], data["email"], data["address"], data["notes"], _now()),
        )
        conn.commit()
        return dict(conn.execute(_SUPPLIER_SELECT + " WHERE s.id = ?", (cur.lastrowid,)).fetchone())


@app.put("/api/suppliers/{supplier_id}")
def update_supplier(supplier_id: int, item: SupplierIn):
    data = _clean_supplier(item)
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM suppliers WHERE id = ?", (supplier_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Vendor not found.")
        conn.execute(
            "UPDATE suppliers SET name = ?, contact = ?, email = ?, address = ?, notes = ? WHERE id = ?",
            (data["name"], data["contact"], data["email"], data["address"], data["notes"], supplier_id),
        )
        conn.commit()
        return dict(conn.execute(_SUPPLIER_SELECT + " WHERE s.id = ?", (supplier_id,)).fetchone())


@app.delete("/api/suppliers/{supplier_id}")
def delete_supplier(supplier_id: int):
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM suppliers WHERE id = ?", (supplier_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Vendor not found.")
        unlinked = conn.execute("UPDATE products SET supplier_id = NULL WHERE supplier_id = ?", (supplier_id,)).rowcount
        conn.execute("DELETE FROM suppliers WHERE id = ?", (supplier_id,))
        conn.commit()
        return {"deleted": supplier_id, "products_unlinked": unlinked}


# --------------------------------------------------------------------------- #
# Customers - full read / write (same shape as vendors)
# --------------------------------------------------------------------------- #
_CUSTOMER_SELECT = """
    SELECT c.*,
           (SELECT COUNT(*) FROM invoices i WHERE i.customer_name = c.name COLLATE NOCASE) AS order_count,
           (SELECT MAX(i.created_at) FROM invoices i WHERE i.customer_name = c.name COLLATE NOCASE) AS last_purchase
    FROM customers c
"""


@app.get("/api/customers")
def list_customers(q: Optional[str] = None):
    with get_db() as conn:
        if q and q.strip():
            like = f"%{q.strip()}%"
            rows = conn.execute(
                _CUSTOMER_SELECT + " WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? ORDER BY c.name",
                (like, like, like),
            ).fetchall()
        else:
            rows = conn.execute(_CUSTOMER_SELECT + " ORDER BY c.name").fetchall()
        return [dict(r) for r in rows]


@app.get("/api/customers/{customer_id}")
def get_customer(customer_id: int):
    with get_db() as conn:
        row = conn.execute(_CUSTOMER_SELECT + " WHERE c.id = ?", (customer_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Customer not found.")
        invoices = [dict(r) for r in conn.execute(
            "SELECT id, total, created_at FROM invoices WHERE customer_name = ? COLLATE NOCASE ORDER BY id DESC LIMIT 20",
            (row["name"],),
        ).fetchall()]
        return {**dict(row), "invoices": invoices}


@app.post("/api/customers", status_code=201)
def create_customer(item: CustomerIn):
    data = _clean_party(item, "Customer")
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO customers (name, phone, email, address, notes, total_spent, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
            (data["name"], data["phone"], data["email"], data["address"], data["notes"], _now()),
        )
        conn.commit()
        return dict(conn.execute(_CUSTOMER_SELECT + " WHERE c.id = ?", (cur.lastrowid,)).fetchone())


@app.put("/api/customers/{customer_id}")
def update_customer(customer_id: int, item: CustomerIn):
    data = _clean_party(item, "Customer")
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM customers WHERE id = ?", (customer_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Customer not found.")
        conn.execute(
            "UPDATE customers SET name = ?, phone = ?, email = ?, address = ?, notes = ? WHERE id = ?",
            (data["name"], data["phone"], data["email"], data["address"], data["notes"], customer_id),
        )
        conn.commit()
        return dict(conn.execute(_CUSTOMER_SELECT + " WHERE c.id = ?", (customer_id,)).fetchone())


@app.delete("/api/customers/{customer_id}")
def delete_customer(customer_id: int):
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM customers WHERE id = ?", (customer_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Customer not found.")
        conn.execute("DELETE FROM customers WHERE id = ?", (customer_id,))  # past invoices are kept
        conn.commit()
        return {"deleted": customer_id}


# --------------------------------------------------------------------------- #
# AI features
# --------------------------------------------------------------------------- #
@app.get("/api/ai/status")
def ai_status():
    """Quick health check for the AI setup (no model call, no cost)."""
    return {"api_key_configured": bool(os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")),
            "models": _model_chain()}


@app.post("/api/ai/copilot")
def ai_shop_copilot(query: CopilotQuery):
    if not query.prompt.strip():
        raise HTTPException(status_code=400, detail="Please type a question.")

    with get_db() as conn:
        products = [dict(r) for r in conn.execute(_PRODUCT_SELECT).fetchall()]
        invoices = [dict(r) for r in conn.execute("SELECT * FROM invoices ORDER BY id DESC LIMIT 20").fetchall()]
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers").fetchall()]
        customers = [dict(r) for r in conn.execute("SELECT name, phone, email, total_spent FROM customers").fetchall()]

    context = json.dumps({"products": products, "recent_invoices": invoices, "suppliers": suppliers, "customers": customers})
    system_instruction = (
        "You are an AI Retail Operations Copilot embedded in a Shop Management System. "
        "Use the provided live store JSON data to answer accurately, calculate profit margins, "
        "spot reorder risks, or draft professional supplier emails/customer messages. Keep answers actionable. "
        "Prices are in Indian rupees (INR)."
    )
    reply = generate(
        f"Store Data:\n{context}\n\nOwner Request: {query.prompt}",
        types.GenerateContentConfig(system_instruction=system_instruction),
    )
    return {"reply": reply}


def build_reorder_plan(conn) -> List[dict]:
    """Rule-based reorder recommendations, grouped by vendor. Works without AI."""
    rows = conn.execute(
        """SELECT p.id, p.sku, p.name, p.stock, p.min_stock, p.cost_price, p.supplier_id,
                  s.name AS supplier_name, s.email AS supplier_email, s.contact AS supplier_contact
           FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
           WHERE p.stock <= p.min_stock ORDER BY s.name, p.name"""
    ).fetchall()
    groups: dict = {}
    for r in rows:
        # Target stock is 3x the minimum (same rule as before); order the difference.
        qty = max(r["min_stock"] * 3 - r["stock"], 1)
        key = r["supplier_id"]
        g = groups.setdefault(key, {
            "supplier_id": key,
            "supplier_name": r["supplier_name"] or "Unassigned (no vendor linked)",
            "supplier_email": r["supplier_email"],
            "supplier_contact": r["supplier_contact"],
            "items": [],
            "estimated_cost": 0.0,
        })
        line_cost = round(qty * r["cost_price"], 2)
        g["items"].append({
            "product_id": r["id"], "sku": r["sku"], "name": r["name"],
            "stock": r["stock"], "min_stock": r["min_stock"],
            "order_qty": qty, "unit_cost": r["cost_price"], "line_cost": line_cost,
        })
        g["estimated_cost"] = round(g["estimated_cost"] + line_cost, 2)
    return list(groups.values())


def _fallback_po(plan: List[dict]) -> str:
    parts = []
    for g in plan:
        lines = "\n".join(
            f"  - {i['name']} ({i['sku']}): {i['order_qty']} units @ Rs {i['unit_cost']:.2f} = Rs {i['line_cost']:.2f}"
            for i in g["items"]
        )
        parts.append(
            f"To: {g['supplier_name']} {('<' + g['supplier_email'] + '>') if g['supplier_email'] else ''}\n"
            f"Subject: Purchase Order Request\n\nHello,\n\nPlease supply the following items:\n{lines}\n\n"
            f"Estimated total: Rs {g['estimated_cost']:.2f}\n\nThank you."
        )
    return "\n\n-----\n\n".join(parts)


@app.post("/api/ai/auto-reorder")
def ai_auto_reorder():
    with get_db() as conn:
        plan = build_reorder_plan(conn)

    if not plan:
        return {"status": "healthy", "plan": [], "draft_po": "All inventory items are above minimum thresholds."}

    items_flagged = sum(len(g["items"]) for g in plan)
    prompt = (
        "Write ready-to-send Purchase Order emails, one per vendor, for the reorder plan below. "
        "Use exactly these quantities and costs (already calculated). Items with no vendor should be "
        "listed at the end as a note for the owner to assign a vendor. Currency is INR (Rs). "
        "Keep each email short and professional.\n\n"
        f"Reorder plan JSON:\n{json.dumps(plan)}"
    )
    try:
        draft = generate(prompt)
        ai_error = None
    except HTTPException as exc:
        # The recommendation itself is rule-based, so still return it with a plain template.
        draft = _fallback_po(plan)
        ai_error = exc.detail

    return {
        "status": "action_required",
        "items_flagged": items_flagged,
        "plan": plan,
        "draft_po": draft,
        "ai_error": ai_error,
    }


def _parse_json_array(text: str):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)  # strip markdown fences if the model adds them
    data = json.loads(text)
    if isinstance(data, dict):
        for key in ("products", "items", "extracted_products"):
            if isinstance(data.get(key), list):
                return data[key]
        data = [data]
    return data


def _num(value, default=0.0) -> float:
    try:
        return float(str(value).replace(",", "").replace("₹", "").strip())
    except (TypeError, ValueError):
        return default


@app.post("/api/ai/scan-invoice")
async def ai_scan_supplier_invoice(file: UploadFile = File(...), supplier_id: Optional[int] = Form(None)):
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    prompt = (
        "Extract all retail products from this supplier bill/receipt. "
        "Return ONLY a valid JSON array of objects with keys: "
        "sku (generate SKU-XXX if missing), name, category, cost_price (number), "
        "sell_price (estimate 1.4x cost), stock (integer quantity)."
    )
    # generate() is synchronous; FastAPI would block the event loop, so run it in a worker thread.
    from starlette.concurrency import run_in_threadpool

    text = await run_in_threadpool(
        generate,
        [types.Part.from_bytes(data=image_bytes, mime_type=file.content_type or "image/jpeg"), prompt],
        types.GenerateContentConfig(response_mime_type="application/json"),
    )
    try:
        raw_items = _parse_json_array(text)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="The AI returned something that is not valid JSON. Please try again.")

    products = []
    for i, it in enumerate(raw_items, start=1):
        if not isinstance(it, dict) or not it.get("name"):
            continue
        cost = _num(it.get("cost_price"))
        sell = _num(it.get("sell_price")) or round(cost * 1.4, 2)
        products.append({
            "sku": str(it.get("sku") or f"SKU-{int(datetime.now().timestamp()) % 100000}-{i}"),
            "name": str(it["name"]),
            "category": str(it.get("category") or "General"),
            "cost_price": max(cost, 0),
            "sell_price": max(sell, 0.01),
            "stock": max(int(_num(it.get("stock"))), 0),
            "supplier_id": supplier_id,
        })
    return {"extracted_products": products}
