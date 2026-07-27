# Autonomous Data Analyst

A full-stack AI-powered data analysis tool. Upload a CSV or Excel file and get automatic data cleaning, statistics, interactive charts, AI-generated insights, natural-language chat with your dataset, downloadable PDF reports, and a fully autonomous AI agent that can run the entire pipeline on its own.

Built as a learning project, one milestone at a time — from a basic file upload all the way to an agentic AI workflow using LangGraph.

---

## Features

- **File Upload** — upload CSV or Excel (`.xlsx`, `.xls`) files
- **Dataset Analysis** — row/column counts, missing values, duplicate rows, data types, numeric vs. categorical columns
- **Automated Cleaning** — removes duplicates, fixes mis-typed columns, fills missing values
- **Statistics** — mean, median, mode, standard deviation, min/max, and a correlation matrix
- **Interactive Charts** — histograms, bar charts, and pie charts powered by Plotly
- **AI Insights** — plain-language, AI-generated explanations of trends and patterns in the data
- **Chat With Your Dataset** — ask natural-language questions and get real, computed answers (not guesses)
- **PDF Report Generator** — download a report with summary stats, a chart, and AI insights
- **Autonomous Agent** — a LangGraph-powered agent that decides on its own how to clean, analyze, and summarize a dataset

---

## Tech Stack

**Frontend**
- React + TypeScript
- Vite
- Tailwind CSS
- Plotly (`react-plotly.js`)

**Backend**
- Python
- FastAPI
- Pandas / NumPy
- Plotly + Kaleido (chart image export for PDFs)
- ReportLab (PDF generation)

**AI**
- Groq API (Llama 3.3 70B)
- LangChain / LangGraph (autonomous agent + tool calling)

---

## Project Structure

```
project/
├── backend/
│   ├── app/
│   │   ├── main.py          # All FastAPI endpoints
│   │   └── uploads/         # Uploaded files, cleaned CSVs, generated reports
│   ├── .env                 # API keys (never committed)
│   └── .gitignore
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx          # Main application UI and logic
│   │   ├── App.css          # Design system / styling
│   │   ├── index.css        # Tailwind import + base reset
│   │   └── main.tsx         # React entry point
│   ├── package.json
│   └── vite.config.ts
│
└── README.md
```

---

## Getting Started

### Prerequisites
- Python 3.10+
- Node.js and npm
- A free [Groq API key](https://console.groq.com/keys)

### Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux

pip install fastapi "uvicorn[standard]" pandas openpyxl python-multipart plotly reportlab kaleido python-dotenv groq langgraph langchain-core langchain-groq
```

Create a `.env` file inside `backend/`:

```
GROQ_API_KEY=your_groq_api_key_here
```

Run the backend:

```bash
uvicorn app.main:app --reload
```

The API will be available at `http://127.0.0.1:8000` (interactive docs at `http://127.0.0.1:8000/docs`).

### Frontend Setup

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

The app will be available at `http://localhost:5173`.

---

## How It Works

1. **Upload** a CSV or Excel file
2. The app **analyzes** it — shape, missing values, duplicates, data types
3. Click **Clean Data** — duplicates removed, mis-typed columns fixed, missing values filled
4. View **statistics** and generate **charts** from the cleaned data
5. Generate **AI insights** or **chat** with your dataset in plain English
6. Download a **PDF report** summarizing everything
7. Or, skip the manual steps entirely and let the **Autonomous Agent** run the whole pipeline on its own

---

## Security Notes

- The `/chat` endpoint uses a restricted `eval()` sandbox (no builtins, single-variable scope, keyword blocklist) to safely run AI-generated Pandas expressions. This is an educational implementation — a production system would use stronger sandboxing.
- Never commit your `.env` file. It's excluded via `.gitignore`.

---

## Roadmap / Possible Next Steps

- Support for more chart types (scatter plots, correlation heatmaps) in the main UI
- User-configurable cleaning rules (choose fill strategy per column)
- Persistent storage (database instead of local file uploads)
- Authentication for multi-user support

---

## License

This project was built for educational purposes.
