import os, sys, shutil, tempfile, json
d = tempfile.mkdtemp()
shutil.copy("" + os.path.join(os.path.dirname(__file__), "shop_manager.db") + "", d + "/t.db")  # user's real db -> tests migration
os.environ["SHOP_DB_PATH"] = d + "/t.db"
os.environ["GEMINI_API_KEY"] = "fake"
sys.path.insert(0, os.path.dirname(__file__))
import main
from fastapi.testclient import TestClient
c = TestClient(main.app)

class Err(Exception):
    def __init__(s, code, message): s.code, s.message = code, message
class R: 
    def __init__(s, t): s.text = t
calls = []
class FakeModels:
    def __init__(s, bad): s.bad = bad
    def generate_content(s, model, contents, config=None):
        calls.append(model)
        if model in s.bad: raise Err(404, f"{model} not available")
        if config is not None and getattr(config, "response_mime_type", None) == "application/json":
            return R('```json\n[{"name":"Mouse","cost_price":"₹100","stock":"3"}]\n```')
        return R("AI says hi")
def fake(bad):
    class C:
        def __init__(s, **k): s.models = FakeModels(bad)
    main.genai.Client = C

def test_migration_and_vendor_crud():
    r = c.get("/api/suppliers"); assert r.status_code == 200 and len(r.json()) >= 2
    r = c.post("/api/suppliers", json={"name": " Zed Co ", "email": "bad"}); assert r.status_code == 400
    r = c.post("/api/suppliers", json={"name": " Zed Co ", "email": "a@b.com", "contact": "123"}); assert r.status_code == 201
    sid = r.json()["id"]; assert r.json()["name"] == "Zed Co"
    r = c.put(f"/api/suppliers/{sid}", json={"name": "Zed Ltd", "notes": "net 30"}); assert r.json()["name"] == "Zed Ltd" and r.json()["email"] is None
    assert c.get("/api/suppliers?q=zed").json()[0]["id"] == sid
    assert c.put("/api/suppliers/999", json={"name": "x"}).status_code == 404
    # link product, check counts, delete unlinks
    pid = c.get("/api/products").json()[0]["id"]
    r = c.patch(f"/api/products/{pid}", json={"supplier_id": sid}); assert r.json()["supplier_name"] == "Zed Ltd"
    detail = c.get(f"/api/suppliers/{sid}").json()
    assert detail["product_count"] == 1 and "sell_price" in detail["products"][0]
    assert c.patch(f"/api/products/{pid}", json={"supplier_id": 999}).status_code == 404
    r = c.delete(f"/api/suppliers/{sid}"); assert r.json()["products_unlinked"] == 1
    assert c.get(f"/api/suppliers/{sid}").status_code == 404
    assert [p for p in c.get("/api/products").json() if p["id"] == pid][0]["supplier_id"] is None
    assert c.post("/api/products", json={"sku":"N1","name":"n","cost_price":1,"sell_price":2,"stock":1,"supplier_id":999}).status_code == 404


def test_manual_stock_and_name_updates():
    created = c.post("/api/products", json={
        "sku": "SKU-TEST-99", "name": "Test Item", "category": "General",
        "cost_price": 10, "sell_price": 20, "stock": 5, "min_stock": 2
    })
    assert created.status_code == 200
    pid = created.json()["id"]

    # Plus stock (+5) and minus stock (-2)
    r = c.post(f"/api/products/{pid}/stock", json={"delta": 5})
    assert r.status_code == 200 and r.json()["stock"] == 10
    r = c.post(f"/api/products/{pid}/stock", json={"delta": -2})
    assert r.status_code == 200 and r.json()["stock"] == 8

    # Empty stock (set to 0) and reject negative delta
    r = c.post(f"/api/products/{pid}/stock", json={"stock": 0})
    assert r.status_code == 200 and r.json()["stock"] == 0
    assert c.post(f"/api/products/{pid}/stock", json={"delta": -1}).status_code == 400
    assert c.post(f"/api/products/{pid}/stock", json={}).status_code == 400

    # Manual update of product name, SKU, and exact stock number
    r = c.patch(f"/api/products/{pid}", json={"name": "Updated Test Item", "sku": "SKU-TEST-100", "stock": 12})
    assert r.status_code == 200
    assert r.json()["name"] == "Updated Test Item" and r.json()["sku"] == "SKU-TEST-100" and r.json()["stock"] == 12
    assert c.patch(f"/api/products/{pid}", json={"name": "   "}).status_code == 400

    # Customer checkout automatically reduces stock
    sale = c.post("/api/checkout", json={"items": [{"product_id": pid, "quantity": 3}]})
    assert sale.status_code == 200
    after = [p for p in c.get("/api/products").json() if p["id"] == pid][0]
    assert after["stock"] == 9

def test_reorder_plan_no_ai_needed():
    fake(bad={"gemini-3.8-flash","gemini-3.6-flash","gemini-2.5-flash"})  # every model fails
    r = c.post("/api/ai/auto-reorder"); j = r.json()
    assert r.status_code == 200 and j["ai_error"] and "Purchase Order" in j["draft_po"]
    assert j["items_flagged"] == 5 and j["plan"][0]["items"][0]["order_qty"] >= 1
    print(json.dumps(j["plan"], indent=1)[:600])

def test_model_fallback_and_copilot():
    calls.clear(); fake(bad={"gemini-3.8-flash"})
    assert c.post("/api/ai/copilot", json={"prompt": "margins?"}).json()["reply"] == "AI says hi"
    assert calls == ["gemini-3.8-flash", "gemini-3.6-flash"]
    r = c.post("/api/ai/copilot", json={"prompt": "  "}); assert r.status_code == 400

def test_error_is_readable():
    fake(bad={"gemini-3.8-flash","gemini-3.6-flash","gemini-2.5-flash"})
    r = c.post("/api/ai/copilot", json={"prompt": "hi"}); assert r.status_code == 502 and "404" in r.json()["detail"]
    os.environ.pop("GEMINI_API_KEY"); os.environ.pop("GOOGLE_API_KEY", None)
    r = c.post("/api/ai/copilot", json={"prompt": "hi"}); assert r.status_code == 503 and "GEMINI_API_KEY" in r.json()["detail"]
    os.environ["GEMINI_API_KEY"] = "fake"

def test_scan():
    fake(bad=set())
    r = c.post("/api/ai/scan-invoice", files={"file": ("r.jpg", b"123", "image/jpeg")}, data={"supplier_id": "1"})
    p = r.json()["extracted_products"][0]
    assert r.status_code == 200 and p["cost_price"] == 100 and p["sell_price"] == 140 and p["stock"] == 3 and p["supplier_id"] == 1

def test_checkout_still_works():
    assert c.post("/api/checkout", json={"items": [{"product_id": 2, "quantity": 1}]}).status_code == 400  # real db is sold out
    c.patch("/api/products/2", json={"stock": 20})
    r = c.post("/api/checkout", json={"items": [{"product_id": 2, "quantity": 1}]}); assert r.status_code == 200
    assert c.post("/api/checkout", json={"items": [{"product_id": 2, "quantity": 99}]}).status_code == 400
    assert c.get("/api/dashboard").json()["metrics"]["supplier_count"] >= 0

def test_customer_crud_and_spend():
    assert len(c.get("/api/customers").json()) == 2
    assert c.post("/api/customers", json={"name": " "}).status_code in (400, 422)
    assert c.post("/api/customers", json={"name": "Rohan", "email": "nope"}).status_code == 400
    r = c.post("/api/customers", json={"name": " Rohan Mehta ", "phone": "99999", "email": "r@m.com"}); assert r.status_code == 201
    cid = r.json()["id"]; assert r.json()["name"] == "Rohan Mehta" and r.json()["total_spent"] == 0
    r = c.put(f"/api/customers/{cid}", json={"name": "Rohan Mehta", "notes": "prefers WhatsApp"}); assert r.json()["phone"] is None and r.json()["notes"]
    assert c.get("/api/customers?q=rohan").json()[0]["id"] == cid
    assert c.put("/api/customers/999", json={"name": "x"}).status_code == 404
    # a sale under this name (different case) adds to lifetime spend and shows in history
    c.patch("/api/products/2", json={"stock": 50})
    sale = c.post("/api/checkout", json={"customer_name": "rohan mehta", "items": [{"product_id": 2, "quantity": 2}]}).json()
    d = c.get(f"/api/customers/{cid}").json()
    assert d["total_spent"] == sale["total"] and d["order_count"] == 1 and d["invoices"][0]["id"] == sale["invoice_id"]
    # walk-in sales don't touch anyone
    before = [x["total_spent"] for x in c.get("/api/customers").json()]
    c.post("/api/checkout", json={"items": [{"product_id": 2, "quantity": 1}]})
    assert before == [x["total_spent"] for x in c.get("/api/customers").json()]
    assert c.delete(f"/api/customers/{cid}").json()["deleted"] == cid
    assert c.get(f"/api/customers/{cid}").status_code == 404
    assert c.get("/api/dashboard").status_code == 200  # invoices survive
