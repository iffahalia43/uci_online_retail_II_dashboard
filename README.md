# Online Retail II — Big Data Analytics Prototype (Java 8 + HTML/CSS/JS)

Interactive prototype built on `clean_retail.txt` (168,536 pipe-delimited rows) and verified against the project's Hadoop MapReduce outputs (`monthly_sales_java.txt` and `country_sales_java.txt`).

## Quick Start (Windows)

From `C:\Users\asus\.gemini\antigravity\scratch\ecom_project`:

### Option 1: Double-click or run `run.bat`
```cmd
run.bat
```

### Option 2: PowerShell
```powershell
.\run.ps1
```

### Option 3: Manual `javac` + `java`
```powershell
mkdir out -Force
& "C:\Program Files\Java\jdk1.8.0_202\bin\javac.exe" -encoding UTF-8 -d out src\RetailAnalyticsEngine.java src\RetailWebServer.java
& "C:\Program Files\Java\jdk1.8.0_202\bin\java.exe" -cp out RetailWebServer 8080
```

Then open **http://127.0.0.1:8080/** in your browser.

*(Optional: pass a different port as an argument, e.g., `RetailWebServer 8090`.)*

## Architecture
- **Java Backend (`src/RetailAnalyticsEngine.java`, `src/RetailWebServer.java`)**
  - Uses Java 8 standard library + `com.sun.net.httpserver.HttpServer` (zero external dependencies).
  - Parses `clean_retail.txt`, supports real-time filtering by **Country** and **Time Coverage** (`All 2010–2011` vs `2011 Full Coverage`), serves JSON at `/api/dashboard` and downloadable CSV at `/api/export.csv`.
  - Cross-checks unfiltered totals against `monthly_sales_java.txt` and `country_sales_java.txt` to display a live **Hadoop Parity** verification badge.
- **Frontend (`web/` and GitHub Pages `docs/`)**
  - Zero-CDN pure SVG visualizations for reliable offline and static presentation:
    - **0. Overview & Parity**: 6 KPI summary cards.
    - **1. Descriptive**: Monthly time-series (line/bar + Revenue/Quantity/Orders), Top 15 Products, Country Breakdown (with Exclude-UK zoom), Interactive World & Europe Bubble Map (click-to-filter), searchable Country table.
    - **2. Diagnostic**: Country × Year-Month Heatmap, Customer Frequency Segments, Price Tier vs. Avg Quantity & Revenue Share bar/line chart.
    - **3. Predictive**: Baseline 2011 linear trend & Jan–Mar 2012 projection (`Projected Monthly Growth` & `Projected Jan–Mar 2012 Revenue`).
    - **4. Prescriptive**: 4 concise plain-English action cards in a 2×2 grid.

## Publish Live on GitHub Pages
1. Run `java -cp out RetailAnalyticsEngine --export-static` (already pre-generated in `docs/data/`).
2. Push this project (or upload `docs/`, `src/`, `clean_retail.txt`, `README.md`) to a GitHub repository.
3. In GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, Folder: `/docs` → Save**.
4. Open your live `https://<username>.github.io/<repo>/` URL. All filters and CSV export work automatically from `docs/data/*.json`.
