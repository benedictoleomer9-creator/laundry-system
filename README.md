# Laundry Shop Management and Real-time Order Tracking System
**Target Deployment: Selected Laundry Shop in Dapitan City, Zamboanga del Norte**

A modern web-based laundry management and customer tracking system structured in a clean **MVC (Model-View-Controller)** pattern with Java (JDK HttpServer + JDBC) powered by **MySQL with Triggers** (and embedded H2 fallback).

---

## 🚀 Quick Start

### Prerequisites
- **Java Development Kit (JDK) 17 or higher** installed (`java -version`, `javac -version`)
- **MySQL Server** (e.g., XAMPP MySQL, WampServer, or standalone MySQL on port 3306)

### Running the System
1. Make sure your MySQL server is running in XAMPP (or standalone).
2. Double-click `run.bat` (or execute `.\run.bat` in Terminal/PowerShell).
3. The system automatically connects to MySQL, initializes `laundry_db`, installs all **Triggers**, and seeds initial services and the admin account.

### Web Access
- **Customer Tracking Portal**: [http://localhost:8080](http://localhost:8080)
  - Direct tracking link: `http://localhost:8080/?code=DPT-XXXXXX`
- **Staff / Admin Dashboard**: [http://localhost:8080/admin.html](http://localhost:8080/admin.html)
  - **Default Username**: `admin`
  - **Default Password**: `admin123`

---

## 🏗️ MVC Architecture & Project Organization

The backend is modularized into clear separation of concerns:

```
src/main/java/com/laundry/
├── Main.java                         # Application entry point & route dispatcher
├── config/                           # Configuration Layer
│   ├── AppConfig.java                # Global settings, paths, environment variables
│   └── DatabaseConfig.java           # DB connection, schema setup & trigger installation
├── models/                           # Model Layer (Entities & Data Structures)
│   ├── User.java                     # Staff account model
│   ├── Customer.java                 # Customer profile model
│   ├── ServiceItem.java              # Laundry service & price/kg model
│   ├── Order.java                    # Laundry order model
│   └── OrderStatusLog.java           # Real-time status audit trail model
├── middleware/                       # Middleware Pipeline
│   ├── ApiException.java             # Structured HTTP API exception
│   ├── AuthMiddleware.java           # Token generation, session validation & guards
│   ├── CorsMiddleware.java           # CORS headers & preflight handler
│   └── ApiRouter.java                # Controller wrapper with error handling & JSON parsing
└── controllers/                      # Controller Layer (Request Handlers)
    ├── AuthController.java           # Staff login endpoint (/api/login)
    ├── ServiceController.java        # Laundry services list & pricing (/api/services)
    ├── OrderController.java          # Order creation, list, update & delete (/api/orders)
    ├── TrackController.java          # Customer tracking & history (/api/track)
    ├── StatsController.java          # Dashboard operational metrics (/api/stats)
    └── StaticFileController.java     # Static assets server (HTML, CSS, JS, SVG)
```

---

## ⚡ MySQL Triggers

The database (`laundry_db`) implements 4 production MySQL triggers located in `database/schema.sql` and installed automatically on startup:

| Trigger Name | Event & Timing | Purpose & Action |
|---|---|---|
| `trg_orders_before_insert` | `BEFORE INSERT ON orders` | **Automatic Price Calculation**: If total is zero/null, looks up `price_per_kg` and calculates `ROUND(weight_kg * rate, 2)`. |
| `trg_orders_after_insert` | `AFTER INSERT ON orders` | **Automatic Order Audit Logging**: Immediately after insert, writes an initial `'Received'` status record into `order_status_log`. |
| `trg_orders_after_update` | `AFTER UPDATE ON orders` | **Real-time Status History Logging**: Fires whenever status changes (`OLD.status <> NEW.status`) and records the timestamp and new status into `order_status_log`. |
| `trg_orders_before_update` | `BEFORE UPDATE ON orders` | **Business Rule Enforcement**: Prevents invalid operations (e.g., raises `SQLSTATE 45000` `'Completed orders cannot be cancelled'`). |

---

## 🌟 Key Features

### 1. Customer Real-time Tracking Portal (`index.html`)
- **Real-Time Stepper**: Clear visual flow: `Received` &rarr; `Washing` &rarr; `Drying` &rarr; `Folding` &rarr; `Ready for Pickup` &rarr; `Completed`.
- **Live Background Polling**: Polls every 8 seconds; displays live timestamps recorded by the MySQL audit triggers.
- **Direct Link Support**: Supports URL queries (`?code=DPT-XXXXXX`) for easy customer sharing.
- **Privacy Masking**: Customer full name is masked for public view.

### 2. Staff Management Dashboard (`admin.html`)
- **Dashboard Metrics**: Live counts of Total Orders, Active Orders, Ready for Pickup, and Total Revenue (₱).
- **Order Creation & Price Estimation**: Real-time price preview as weight is entered.
- **Official Printable Claim Slip**: Print formatted claim slips directly from the browser.
- **Search & Filter**: Search orders by tracking code, customer name, phone number, or status.
- **Service & Pricing Manager**: Adjust service rates or add new services.

---

## ⚙️ Configuration & Environment Variables

| Variable | Default Value | Description |
|---|---|---|
| `PORT` | `8080` | Port for the HTTP web server |
| `DB_URL` | `jdbc:mysql://localhost:3306/laundry_db?...` | MySQL connection URL (falls back to H2 if MySQL is unavailable) |
| `DB_USER` | `root` | Database username (default XAMPP user) |
| `DB_PASS` | `""` | Database password (default XAMPP password) |
| `WEB_DIR` | `frontend` | Directory containing static web assets |
