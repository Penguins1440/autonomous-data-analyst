# main.py
# This is the entry point of our backend application.

from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import json
import shutil
import os
import io
from dotenv import load_dotenv
from groq import Groq
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from langchain_core.tools import tool
from langchain_groq import ChatGroq
from langgraph.prebuilt import create_react_agent

# Load variables from the .env file into the environment.
load_dotenv()

# Create a Groq client using the API key stored in .env
groq_client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

# Create the FastAPI application instance.
app = FastAPI()

# --- CORS setup ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Existing test route from Milestone 0.
@app.get("/")
def read_root():
    return {"message": "Backend is alive!"}

# Build an absolute path to "app/uploads", based on where this file (main.py) lives.
UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# This is our upload endpoint.
@app.post("/upload")
def upload_file(file: UploadFile = File(...)):
    file_path = os.path.join(UPLOAD_FOLDER, file.filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return {"filename": file.filename, "message": "File uploaded successfully!"}


# This endpoint analyzes a file that's already been uploaded.
@app.get("/analyze")
def analyze_file(filename: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    _, file_extension = os.path.splitext(filename)
    file_extension = file_extension.lower()

    if file_extension == ".csv":
        df = pd.read_csv(file_path)
    elif file_extension in [".xlsx", ".xls"]:
        df = pd.read_excel(file_path)
    else:
        return {"error": f"Unsupported file type: {file_extension}"}

    num_rows, num_columns = df.shape
    column_names = df.columns.tolist()

    missing_values = df.isnull().sum().to_dict()
    duplicate_rows = int(df.duplicated().sum())
    data_types = {col: str(dtype) for col, dtype in df.dtypes.items()}
    numeric_columns = df.select_dtypes(include="number").columns.tolist()
    categorical_columns = [col for col in column_names if col not in numeric_columns]

    return {
        "num_rows": num_rows,
        "num_columns": num_columns,
        "column_names": column_names,
        "missing_values": missing_values,
        "duplicate_rows": duplicate_rows,
        "data_types": data_types,
        "numeric_columns": numeric_columns,
        "categorical_columns": categorical_columns,
    }


# This endpoint cleans a file that's already been uploaded, and saves a new cleaned version.
@app.get("/clean")
def clean_file(filename: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    _, file_extension = os.path.splitext(filename)
    file_extension = file_extension.lower()

    if file_extension == ".csv":
        df = pd.read_csv(file_path)
    elif file_extension in [".xlsx", ".xls"]:
        df = pd.read_excel(file_path)
    else:
        return {"error": f"Unsupported file type: {file_extension}"}

    rows_before = df.shape[0]
    df = df.drop_duplicates()
    duplicates_removed = rows_before - df.shape[0]

    columns_converted = []
    for column in df.columns:
        if df[column].dtype == "object":
            converted = pd.to_numeric(df[column], errors="coerce")
            percent_valid = converted.notnull().mean()
            if percent_valid > 0.5:
                df[column] = converted
                columns_converted.append(column)

    missing_filled = {}
    for column in df.columns:
        missing_count = df[column].isnull().sum()
        if missing_count > 0:
            if pd.api.types.is_numeric_dtype(df[column]):
                fill_value = df[column].median()
                df[column] = df[column].fillna(fill_value)
            else:
                fill_value = "Unknown"
                df[column] = df[column].fillna(fill_value)

            missing_filled[column] = {
                "count_filled": int(missing_count),
                "filled_with": str(fill_value),
            }

    name_without_extension, _ = os.path.splitext(filename)
    cleaned_filename = f"{name_without_extension}_cleaned.csv"
    cleaned_path = os.path.join(UPLOAD_FOLDER, cleaned_filename)
    df.to_csv(cleaned_path, index=False)

    return {
        "cleaned_filename": cleaned_filename,
        "duplicates_removed": int(duplicates_removed),
        "columns_converted_to_numeric": columns_converted,
        "missing_values_filled": missing_filled,
        "num_rows_after_cleaning": df.shape[0],
    }


# This endpoint computes basic statistics on the CLEANED version of a file.
@app.get("/statistics")
def get_statistics(filename: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    if not os.path.exists(file_path):
        return {"error": f"File not found: {filename}"}

    df = pd.read_csv(file_path)
    numeric_df = df.select_dtypes(include="number")

    if numeric_df.empty:
        return {"error": "No numeric columns found to analyze."}

    stats = {}
    for column in numeric_df.columns:
        col_data = numeric_df[column]
        mode_values = col_data.mode()
        mode_result = float(mode_values.iloc[0]) if not mode_values.empty else None

        stats[column] = {
            "mean": float(col_data.mean()),
            "median": float(col_data.median()),
            "mode": mode_result,
            "std_dev": float(col_data.std()),
            "min": float(col_data.min()),
            "max": float(col_data.max()),
        }

    correlation_matrix = numeric_df.corr().round(2).to_dict()

    return {
        "statistics": stats,
        "correlation": correlation_matrix,
    }


# This endpoint generates a chart from the CLEANED data.
@app.get("/chart")
def get_chart(filename: str, chart_type: str, column: str = None, column2: str = None):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    if not os.path.exists(file_path):
        return {"error": f"File not found: {filename}"}

    df = pd.read_csv(file_path)

    if chart_type == "histogram":
        fig = px.histogram(df, x=column, title=f"Distribution of {column}")

    elif chart_type == "bar":
        value_counts = df[column].value_counts().reset_index()
        value_counts.columns = [column, "count"]
        fig = px.bar(value_counts, x=column, y="count", title=f"Counts of {column}")

    elif chart_type == "pie":
        value_counts = df[column].value_counts().reset_index()
        value_counts.columns = [column, "count"]
        fig = px.pie(value_counts, names=column, values="count", title=f"Proportions of {column}")

    elif chart_type == "scatter":
        fig = px.scatter(df, x=column, y=column2, title=f"{column} vs {column2}")

    elif chart_type == "heatmap":
        numeric_df = df.select_dtypes(include="number")
        correlation_matrix = numeric_df.corr()
        fig = go.Figure(
            data=go.Heatmap(
                z=correlation_matrix.values,
                x=correlation_matrix.columns.tolist(),
                y=correlation_matrix.columns.tolist(),
                colorscale="RdBu",
                zmin=-1,
                zmax=1,
            )
        )
        fig.update_layout(title="Correlation Heatmap")

    else:
        return {"error": f"Unsupported chart_type: {chart_type}"}

    chart_json = json.loads(fig.to_json())
    return {"chart": chart_json}


# This endpoint asks the AI to explain the dataset's statistics in plain language.
@app.get("/insights")
def get_insights(filename: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    if not os.path.exists(file_path):
        return {"error": f"File not found: {filename}"}

    df = pd.read_csv(file_path)
    numeric_df = df.select_dtypes(include="number")

    if numeric_df.empty:
        return {"error": "No numeric columns found to analyze."}

    briefing_lines = []
    briefing_lines.append(f"Dataset has {df.shape[0]} rows and {df.shape[1]} columns.")
    briefing_lines.append(f"Columns: {', '.join(df.columns.tolist())}")

    for column in numeric_df.columns:
        col_data = numeric_df[column]
        briefing_lines.append(
            f"Column '{column}': mean={col_data.mean():.2f}, "
            f"median={col_data.median():.2f}, "
            f"std_dev={col_data.std():.2f}, "
            f"min={col_data.min():.2f}, max={col_data.max():.2f}"
        )

    correlation_matrix = numeric_df.corr().round(2)
    briefing_lines.append("Correlations between numeric columns:")
    briefing_lines.append(correlation_matrix.to_string())

    briefing_text = "\n".join(briefing_lines)

    prompt = f"""You are a data analyst. Based on the following dataset summary,
write 3-5 clear bullet points describing trends, patterns, outliers, or
business-relevant insights. Be concise and avoid repeating raw numbers
that were already given; instead, interpret what they mean.

Dataset Summary:
{briefing_text}
"""

    response = groq_client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": prompt}],
    )

    insights_text = response.choices[0].message.content

    return {"insights": insights_text}


# This endpoint lets the user ask a natural-language question about the dataset.
@app.get("/chat")
def chat_with_data(filename: str, question: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    if not os.path.exists(file_path):
        return {"error": f"File not found: {filename}"}

    df = pd.read_csv(file_path)

    column_info = ", ".join(f"{col} ({df[col].dtype})" for col in df.columns)

    prompt = f"""You are given a pandas DataFrame called df with these columns:
{column_info}

Write ONE single-line pandas expression (using df) that answers this question:
"{question}"

Rules:
- Respond with ONLY the expression itself, nothing else.
- No explanations, no code fences, no imports, no assignments.
- Use only read-only operations (filtering, grouping, aggregating, sorting).
- Do not use exec, eval, open, __import__, or any file/system access.
"""

    response = groq_client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": prompt}],
    )

    expression = response.choices[0].message.content.strip()

    forbidden_keywords = [
        "import", "exec", "eval", "open(", "__", "os.", "sys.",
        "subprocess", "input(", "globals", "locals", "del ", "="
    ]
    lowered = expression.lower()
    for keyword in forbidden_keywords:
        if keyword in lowered:
            return {
                "question": question,
                "expression": expression,
                "error": "Generated expression was blocked for safety reasons.",
            }

    try:
        result = eval(expression, {"__builtins__": {}}, {"df": df})

        if hasattr(result, "to_dict"):
            result = result.to_dict()
        elif hasattr(result, "item"):
            result = result.item()

        return {
            "question": question,
            "expression": expression,
            "answer": result,
        }
    except Exception as e:
        return {
            "question": question,
            "expression": expression,
            "error": f"Could not evaluate expression: {str(e)}",
        }


# This endpoint generates a downloadable PDF report summarizing the dataset.
@app.get("/report")
def generate_report(filename: str):
    file_path = os.path.join(UPLOAD_FOLDER, filename)

    if not os.path.exists(file_path):
        return {"error": f"File not found: {filename}"}

    df = pd.read_csv(file_path)
    numeric_df = df.select_dtypes(include="number")

    report_path = os.path.join(UPLOAD_FOLDER, "report.pdf")
    c = canvas.Canvas(report_path, pagesize=letter)
    width, height = letter

    y = height - 50

    def write_line(text, size=11, gap=16):
        nonlocal y
        c.setFont("Helvetica", size)
        c.drawString(50, y, text)
        y -= gap

    write_line("Autonomous Data Analyst - Report", size=18, gap=30)

    write_line("Dataset Summary", size=14, gap=20)
    write_line(f"Rows: {df.shape[0]}   Columns: {df.shape[1]}")
    write_line(f"Duplicate Rows: {int(df.duplicated().sum())}")
    write_line(f"Columns: {', '.join(df.columns.tolist())}", gap=25)

    write_line("Statistics", size=14, gap=20)
    for column in numeric_df.columns:
        col_data = numeric_df[column]
        write_line(
            f"{column}: mean={col_data.mean():.2f}, median={col_data.median():.2f}, "
            f"std_dev={col_data.std():.2f}, min={col_data.min():.2f}, max={col_data.max():.2f}"
        )
    y -= 10

    if not numeric_df.empty:
        first_numeric_col = numeric_df.columns[0]
        fig = px.histogram(df, x=first_numeric_col, title=f"Distribution of {first_numeric_col}")

        image_bytes = fig.to_image(format="png", width=500, height=300)
        image = ImageReader(io.BytesIO(image_bytes))

        if y < 320:
            c.showPage()
            y = height - 50

        c.drawImage(image, 50, y - 300, width=500, height=300)
        y -= 320

    if y < 150:
        c.showPage()
        y = height - 50

    write_line("AI Insights", size=14, gap=20)

    if not numeric_df.empty:
        briefing_lines = [f"Dataset has {df.shape[0]} rows and {df.shape[1]} columns."]
        for column in numeric_df.columns:
            col_data = numeric_df[column]
            briefing_lines.append(
                f"{column}: mean={col_data.mean():.2f}, median={col_data.median():.2f}"
            )
        briefing_text = "\n".join(briefing_lines)

        prompt = f"""Based on this dataset summary, write 3 short bullet points
with key insights. Keep each bullet under 15 words.

{briefing_text}
"""
        response = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
        )
        insights_text = response.choices[0].message.content

        for line in insights_text.split("\n"):
            while len(line) > 90:
                write_line(line[:90])
                line = line[90:]
            write_line(line)

    c.save()

    return FileResponse(report_path, filename="data_analysis_report.pdf", media_type="application/pdf")


# --- Define tools the agent can use ---
# Each tool wraps one of our EXISTING pieces of logic, so the agent can call them.

@tool
def clean_dataset_tool(filename: str) -> str:
    """Cleans the dataset: removes duplicates, fixes data types, fills missing values.
    Returns a message stating the cleaned filename to use in later steps."""
    result = clean_file(filename)
    cleaned_name = result["cleaned_filename"]
    return (
        f"Cleaning complete. Duplicates removed: {result['duplicates_removed']}. "
        f"The cleaned filename is: {cleaned_name}. "
        f"Use exactly this filename (just the text '{cleaned_name}') for the next tool calls."
    )

@tool
def get_statistics_tool(cleaned_filename: str) -> str:
    """Computes mean, median, mode, std dev, and correlation for a CLEANED file."""
    result = get_statistics(cleaned_filename)
    return json.dumps(result)

@tool
def get_insights_tool(cleaned_filename: str) -> str:
    """Generates AI-written insights about trends and patterns for a CLEANED file."""
    result = get_insights(cleaned_filename)
    return json.dumps(result)

@tool
def make_chart_tool(cleaned_filename: str, chart_type: str, column: str, column2: str = None) -> str:
    """Creates a chart from a CLEANED file and returns it as Plotly JSON.

    Args:
        cleaned_filename: the cleaned CSV filename.
        chart_type: one of "histogram", "bar", "pie", "scatter", "heatmap".
            Use "histogram" for the distribution of one numeric column.
            Use "bar" or "pie" for counts of one categorical column.
            Use "scatter" to compare two numeric columns (needs column2).
            Use "heatmap" to show correlation between ALL numeric columns
            (column and column2 are ignored for heatmap).
        column: the column to chart. Required for all types except heatmap.
        column2: the second column, only used for "scatter".

    Returns the chart as a JSON string. Do not try to describe the raw JSON
    to the user - just confirm the chart was created.
    """
    result = get_chart(cleaned_filename, chart_type, column, column2)
    return json.dumps(result)

@tool
def chat_with_data_tool(cleaned_filename: str, question: str) -> str:
    """Answers a specific natural-language question about the data in a CLEANED
    file, e.g. "what is the average salary?" or "which department has the most
    employees?". Returns the pandas expression used and the answer."""
    result = chat_with_data(cleaned_filename, question)
    return json.dumps(result)

@tool
def generate_report_tool(cleaned_filename: str) -> str:
    """Generates a downloadable PDF report (summary, chart, AI insights) for a
    CLEANED file and saves it to disk as report.pdf. Returns confirmation only -
    the actual PDF is retrieved separately by the frontend via the /report endpoint."""
    generate_report(cleaned_filename)
    return json.dumps({"status": "report.pdf generated successfully"})


# This endpoint runs a fully autonomous agent that decides which steps to take.
@app.get("/agent")
def run_agent(filename: str):
    # temperature=0 makes the model's tool-calling behavior as precise and
    # consistent as possible, reducing formatting errors during tool calls.
    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        api_key=os.environ.get("GROQ_API_KEY"),
        temperature=0,
    )

    tools = [
        clean_dataset_tool,
        get_statistics_tool,
        get_insights_tool,
        make_chart_tool,
        chat_with_data_tool,
        generate_report_tool,
    ]

    agent = create_react_agent(llm, tools)

    instructions = f"""Analyze the file "{filename}".
Step 1: Call clean_dataset_tool with the filename.
Step 2: Call get_statistics_tool with the cleaned filename from step 1.
Step 3: Call get_insights_tool with the same cleaned filename.
Step 4: Write a short plain-language summary of what you found.
"""

    result = agent.invoke({"messages": [{"role": "user", "content": instructions}]})

    final_message = result["messages"][-1].content

    return {"summary": final_message}