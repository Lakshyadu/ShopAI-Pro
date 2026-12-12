# ⚡ ShopAI Pro: AI Shop Manager

An AI-powered retail management system for small stores. It combines **POS billing**, **inventory management**, **CRM and supplier records**, and an **AI Retail Copilot** (Google Gemini) in a single app that runs on web, Android and iOS.

> Frontend: React Native (Expo + Expo Router) · Backend: Python (FastAPI) · Database: SQLite · AI: Google Gemini 2.5 Flash

---

## 📸 Screenshots

Add your screenshots to a `docs/` folder and link them here:

```md
![Dashboard](docs/dashboard.png)
```

---

## ✨ Features

| Module | What it does |
|---|---|
| **AI Dashboard** | Live KPIs: total revenue, inventory value, total SKUs and low-stock alerts |
| **AI Retail Copilot** | Ask questions in plain English (for example "Which products have the highest profit margin?" or "Summarize low stock risks") and get answers based on your live store data |
| **Auto-Draft Supplier PO** | One click generates a ready-to-send purchase order email for every low-stock item, with suggested quantities and estimated cost |
| **POS Billing** | Add products to a cart, enter the customer name, and generate an invoice with 18% GST. Stock is deducted automatically |
| **Inventory & Scan** | Add products manually, or upload a photo of a supplier bill and let AI extract the products and add them to inventory |
| **CRM & Suppliers** | View customers (phone, lifetime spend) and suppliers (contact, email) |

Other details:
- Responsive layout: sidebar on desktop (width ≥ 768px), bottom tab bar on mobile
- Checkout is transactional (`BEGIN IMMEDIATE` with rollback), so stock and invoices never go out of sync
- Stock is validated at checkout, and overselling is rejected with a clear error
- The database is created and seeded with demo data on first run

---

## 🧱 Tech Stack

**Frontend**
- React Native 0.76 + Expo SDK 52
- Expo Router 4 (file-based routing)
- `expo-image-picker` (invoice scanning)
- `@expo/vector-icons` (Ionicons)
- TypeScript (strict mode)
- `react-native-web` (runs in the browser)

**Backend**
- FastAPI + Uvicorn
- Pydantic v2 (request validation)
- SQLite (via the standard `sqlite3` module)
- `google-genai` SDK (Gemini 2.5 Flash)
- `python-dotenv`, `python-multipart`

---

## 📁 Project Structure

```
ai-shop-manager-pro/
└── ai-shop-manager/
    ├── backend/
    │   ├── main.py              # FastAPI app: DB setup, REST API, AI endpoints
    │   ├── requirements.txt     # Python dependencies
    │   ├── shop_manager.db      # SQLite database (auto-created)
    │   └── .env                 # GEMINI_API_KEY (not committed)
    ├── frontend/
    │   ├── app/
    │   │   ├── _layout.tsx      # Responsive shell: sidebar / bottom tabs
    │   │   ├── index.tsx        # AI Dashboard
    │   │   ├── pos.tsx          # POS Billing & Checkout
    │   │   ├── inventory.tsx    # Inventory & AI Bill Scanner
    │   │   └── crm.tsx          # Customers & Suppliers
    │   ├── app.json             # Expo config
    │   ├── package.json
    │   └── tsconfig.json
    └── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and npm
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey) (free tier available)

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd ai-shop-manager-pro/ai-shop-manager
```

### 2. Backend setup

```bash
cd backend

# create and activate a virtual environment
python -m venv .venv
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

# install dependencies
pip install -r requirements.txt
```

Create `backend/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

Start the API server:

```bash
uvicorn main:app --reload --port 8000
```

The API runs at **http://127.0.0.1:8000**. Interactive docs are at **http://127.0.0.1:8000/docs**.

### 3. Frontend setup

Open a second terminal:

```bash
cd frontend
npm install

# run in the browser
npx expo start --web
```

The web app opens at **http://localhost:8081**.

For a phone or emulator, run `npx expo start` and scan the QR code with Expo Go. On a physical device, `localhost` points to the phone itself, so set the API URL to your computer's LAN IP (see below).

### 4. Configure the API URL (optional)

By default the frontend calls `http://localhost:8000`. To change it, create `frontend/.env`:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.10:8000
```

Restart Expo with `npx expo start --clear` after changing it.

---

## 🔌 API Reference

Base URL: `http://localhost:8000`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/dashboard` | KPIs (revenue, inventory value, SKU count, low-stock count), low-stock items and the 10 most recent invoices |
| `GET` | `/api/products` | List all products |
| `POST` | `/api/products` | Create a product. Returns `400` if the SKU already exists |
| `POST` | `/api/checkout` | Process a sale: validates stock, deducts inventory, creates an invoice |
| `GET` | `/api/crm` | List customers and suppliers |
| `POST` | `/api/ai/copilot` | Ask the AI a question about your store data |
| `POST` | `/api/ai/auto-reorder` | Generate a purchase order email for low-stock items |
| `POST` | `/api/ai/scan-invoice` | Upload a supplier bill image and get extracted products as JSON |

### Example requests

**Create a product**
```bash
curl -X POST http://localhost:8000/api/products \
  -H "Content-Type: application/json" \
  -d '{"sku":"SKU-201","name":"Webcam HD","category":"Electronics","cost_price":900,"sell_price":1499,"stock":12,"min_stock":5}'
```

**Checkout**
```bash
curl -X POST http://localhost:8000/api/checkout \
  -H "Content-Type: application/json" \
  -d '{"customer_name":"Aarav Sharma","tax_rate":0.18,"items":[{"product_id":1,"quantity":2}]}'
```

**Ask the Copilot**
```bash
curl -X POST http://localhost:8000/api/ai/copilot \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Which products have the highest profit margin?"}'
```

**Scan a supplier invoice**
```bash
curl -X POST http://localhost:8000/api/ai/scan-invoice -F "file=@receipt.jpg"
```

---

## 🗄️ Database Schema

SQLite file: `backend/shop_manager.db` (created automatically on first start).

| Table | Columns |
|---|---|
| `products` | `id`, `sku` (unique), `name`, `category`, `cost_price`, `sell_price`, `stock`, `min_stock` |
| `invoices` | `id`, `customer_name`, `subtotal`, `tax`, `total`, `items_json`, `created_at` |
| `customers` | `id`, `name`, `phone`, `total_spent` |
| `suppliers` | `id`, `name`, `contact`, `email` |
| `categories` | `id`, `name` (unique) |

On first run, the app seeds 4 demo products, 2 suppliers and 2 customers. To reset, stop the server, delete `shop_manager.db` and start it again.

---

## 🤖 How the AI Features Work

- **Copilot**: the backend sends your products, the last 20 invoices and your suppliers to Gemini as JSON context, along with your question. The model calculates margins, flags reorder risks, or drafts messages from that data.
- **Auto-reorder**: finds products where `stock <= min_stock`, then asks Gemini to draft a purchase order email that recommends at least 3x `min_stock` per item and estimates the cost from `cost_price`.
- **Invoice scanner**: sends the image to Gemini with a prompt that asks for a JSON array of products (`sku`, `name`, `category`, `cost_price`, `sell_price` estimated at 1.4x cost, `stock`). The frontend then saves each item through `POST /api/products`.

Model used: `gemini-2.5-flash`. Change it in `backend/main.py` if you prefer another model.

---

## ⚠️ Known Limitations

This is a work in progress. Current limitations:

- **No authentication**, and CORS is open (`*`). Do not expose it to the internet as is.
- **Customer `total_spent` is not updated** after a sale. Checkout stores only a customer name on the invoice.
- **Inventory value depends on cost price.** Products added with no cost price count as ₹0 in the dashboard's Inventory Value.
- **Scanned products are saved without review.** Check AI-extracted items and prices before relying on them.
- The `min_stock` threshold is fixed at 5 for products added from the UI.
- The GST rate (18%) is hardcoded in the POS screen.
- Seed prices are demo values, not real rupee amounts.
- The `categories` table is created but not used yet.
- The `.env` file contains your API key. Add it to `.gitignore`.

---

## 🛣️ Roadmap

- [ ] Login and role-based access (owner / cashier)
- [ ] Edit and delete products; configurable `min_stock`
- [ ] Update customer spend and purchase history on checkout
- [ ] Invoice history, printable PDF receipts, WhatsApp sharing
- [ ] Sales analytics and charts (daily / weekly revenue, top sellers)
- [ ] Barcode scanning with the camera
- [ ] Review screen before saving AI-scanned products
- [ ] Send purchase orders to suppliers directly by email
- [ ] Deployment (Docker, hosted backend)

---

## 🔒 Security Notes

- Never commit `backend/.env`. Add this to `.gitignore`:
  ```
  .env
  .venv/
  __pycache__/
  node_modules/
  .expo/
  shop_manager.db
  ```
- If your API key is ever exposed, revoke it in Google AI Studio and create a new one.

---

## 🧪 Troubleshooting

| Problem | Fix |
|---|---|
| `GEMINI_API_KEY not configured` | Create `backend/.env` with your key and restart Uvicorn |
| Dashboard shows a loading spinner forever | The backend is not running, or `EXPO_PUBLIC_API_URL` is wrong. Open `http://localhost:8000/docs` to check |
| Works on web but not on a phone | Use your computer's LAN IP in `EXPO_PUBLIC_API_URL`, and start Uvicorn with `--host 0.0.0.0` |
| Stale bundle or odd errors in Expo | Run `npx expo start --web --clear` |
| `SKU already exists` | SKUs must be unique. Use a different SKU |
| AI scan returns an error | Use a clear, well-lit image (JPG or PNG) and check that your Gemini key has quota |

---

## 🤝 Contributing

Issues and pull requests are welcome. Fork the repo, create a feature branch, and open a PR.

## 📄 License

Add a license of your choice (for example MIT) in a `LICENSE` file.

## 👤 Author

**Your Name**: [LinkedIn](https://linkedin.com/in/your-profile) · [GitHub](https://github.com/your-username)

---

⭐ If you find this project useful, consider giving it a star!
