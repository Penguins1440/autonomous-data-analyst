import { useState } from "react";
import Plot from "react-plotly.js";
import "./App.css";

interface AnalysisResult {
  num_rows: number;
  num_columns: number;
  column_names: string[];
  missing_values: Record<string, number>;
  duplicate_rows: number;
  data_types: Record<string, string>;
  numeric_columns: string[];
  categorical_columns: string[];
}

interface MissingValueFillInfo {
  count_filled: number;
  filled_with: string;
}

interface CleaningResult {
  cleaned_filename: string;
  duplicates_removed: number;
  columns_converted_to_numeric: string[];
  missing_values_filled: Record<string, MissingValueFillInfo>;
  num_rows_after_cleaning: number;
}

interface ColumnStats {
  mean: number;
  median: number;
  mode: number | null;
  std_dev: number;
  min: number;
  max: number;
}

interface StatisticsResult {
  statistics: Record<string, ColumnStats>;
  correlation: Record<string, Record<string, number>>;
}

interface ChatEntry {
  question: string;
  expression?: string;
  answer?: any;
  error?: string;
}

function App() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [cleaning, setCleaning] = useState<CleaningResult | null>(null);
  const [currentFilename, setCurrentFilename] = useState<string>("");
  const [statistics, setStatistics] = useState<StatisticsResult | null>(null);
  const [chartData, setChartData] = useState<any>(null);
  const [selectedChartType, setSelectedChartType] = useState("histogram");
  const [selectedColumn, setSelectedColumn] = useState("");
  const [insights, setInsights] = useState<string>("");
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [agentSummary, setAgentSummary] = useState<string>("");
  const [loadingAgent, setLoadingAgent] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      setSelectedFile(event.target.files[0]);
      setAnalysis(null);
    }
  };

  const analyzeFile = async (filename: string) => {
    try {
      const response = await fetch(
        `http://127.0.0.1:8000/analyze?filename=${encodeURIComponent(filename)}`
      );
      const data = await response.json();
      setAnalysis(data);
    } catch (error) {
      setMessage("Analysis failed. Is the backend running?");
    }
  };

  const fetchStatistics = async (cleanedFilename: string) => {
    try {
      const response = await fetch(
        `http://127.0.0.1:8000/statistics?filename=${encodeURIComponent(cleanedFilename)}`
      );
      const data = await response.json();
      setStatistics(data);
    } catch (error) {
      setMessage("Fetching statistics failed. Is the backend running?");
    }
  };

  const fetchChart = async () => {
    if (!cleaning || !selectedColumn) {
      setMessage("Please clean data and choose a column first.");
      return;
    }

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/chart?filename=${encodeURIComponent(
          cleaning.cleaned_filename
        )}&chart_type=${selectedChartType}&column=${encodeURIComponent(selectedColumn)}`
      );
      const data = await response.json();
      setChartData(data.chart);
    } catch (error) {
      setMessage("Fetching chart failed. Is the backend running?");
    }
  };

  const fetchInsights = async () => {
    if (!cleaning) {
      setMessage("Please clean data first.");
      return;
    }

    setLoadingInsights(true);
    setInsights("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/insights?filename=${encodeURIComponent(
          cleaning.cleaned_filename
        )}`
      );
      const data = await response.json();
      setInsights(data.insights || data.error || "No insights returned.");
    } catch (error) {
      setMessage("Fetching insights failed. Is the backend running?");
    } finally {
      setLoadingInsights(false);
    }
  };

  const askQuestion = async () => {
    if (!cleaning || !chatQuestion.trim()) {
      setMessage("Please clean data and type a question first.");
      return;
    }

    setLoadingChat(true);
    const questionAsked = chatQuestion;
    setChatQuestion("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/chat?filename=${encodeURIComponent(
          cleaning.cleaned_filename
        )}&question=${encodeURIComponent(questionAsked)}`
      );
      const data = await response.json();

      setChatHistory((prev) => [...prev, data]);
    } catch (error) {
      setChatHistory((prev) => [
        ...prev,
        { question: questionAsked, error: "Failed to reach the backend." },
      ]);
    } finally {
      setLoadingChat(false);
    }
  };

  const runAgent = async () => {
    if (!currentFilename) {
      setMessage("Please upload a file first.");
      return;
    }

    setLoadingAgent(true);
    setAgentSummary("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/agent?filename=${encodeURIComponent(currentFilename)}`
      );
      const data = await response.json();
      setAgentSummary(data.summary || data.error || "No summary returned.");
    } catch (error) {
      setMessage("Running the agent failed. Is the backend running?");
    } finally {
      setLoadingAgent(false);
    }
  };

  const downloadReport = () => {
    if (!cleaning) {
      setMessage("Please clean data first.");
      return;
    }

    const url = `http://127.0.0.1:8000/report?filename=${encodeURIComponent(
      cleaning.cleaned_filename
    )}`;

    window.open(url, "_blank");
  };

  const handleClean = async () => {
    if (!currentFilename) {
      setMessage("Please upload a file first.");
      return;
    }

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/clean?filename=${encodeURIComponent(currentFilename)}`
      );
      const data = await response.json();
      setCleaning(data);

      await fetchStatistics(data.cleaned_filename);
    } catch (error) {
      setMessage("Cleaning failed. Is the backend running?");
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setMessage("Please choose a file first.");
      return;
    }

    setMessage("Uploading...");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const response = await fetch("http://127.0.0.1:8000/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setMessage(data.message + " (" + data.filename + ")");
      setCurrentFilename(data.filename);
      setCleaning(null);

      await analyzeFile(data.filename);
    } catch (error) {
      setMessage("Upload failed. Is the backend running?");
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="eyebrow">Data Pipeline Console</div>
        <h1 className="app-title">Autonomous Data Analyst</h1>
        <p className="app-subtitle">
          Upload a dataset and run it through cleaning, statistics, charts, and AI analysis.
        </p>
      </header>

      <div className="pipeline">
        {/* Stage 01 — Upload */}
        <div className="stage active">
          <div className="stage-rail-col">
            <div className="stage-marker">01</div>
            <div className="stage-line" />
          </div>
          <div className="panel">
            <p className="panel-header">Stage 01</p>
            <h2 className="panel-title">Upload dataset</h2>
            <p className="panel-desc">CSV or Excel file.</p>

            <div className="row">
              <input type="file" onChange={handleFileChange} className="file-input" />
              <button onClick={handleUpload} className="btn btn-primary">
                Upload
              </button>
            </div>

            {message && <p className="status-msg">{message}</p>}
          </div>
        </div>

        {/* Stage 02 — Autonomous Agent */}
        {currentFilename && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">02</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 02 · Optional</p>
              <h2 className="panel-title">Autonomous agent</h2>
              <p className="panel-desc">
                Let the AI agent decide what to do with this file on its own — cleaning,
                statistics, and insights in one pass.
              </p>
              <button onClick={runAgent} disabled={loadingAgent} className="btn">
                {loadingAgent ? "Agent is working..." : "Run agent"}
              </button>

              {agentSummary && <div className="agent-summary">{agentSummary}</div>}
            </div>
          </div>
        )}

        {/* Stage 03 — Dataset Summary */}
        {analysis && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">03</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 03</p>
              <h2 className="panel-title">Dataset summary</h2>

              <div className="readout-grid">
                <div className="readout">
                  <div className="readout-label">Rows</div>
                  <div className="readout-value">{analysis.num_rows}</div>
                </div>
                <div className="readout">
                  <div className="readout-label">Columns</div>
                  <div className="readout-value">{analysis.num_columns}</div>
                </div>
                <div className="readout">
                  <div className="readout-label">Duplicate rows</div>
                  <div className="readout-value">{analysis.duplicate_rows}</div>
                </div>
              </div>

              <p className="panel-desc">Columns: {analysis.column_names.join(", ")}</p>

              <ul className="kv-list">
                {Object.entries(analysis.missing_values).map(([column, count]) => (
                  <li key={column}>
                    <span>{column} missing</span>
                    <span>{count}</span>
                  </li>
                ))}
              </ul>

              <ul className="kv-list">
                {Object.entries(analysis.data_types).map(([column, dtype]) => (
                  <li key={column}>
                    <span>{column}</span>
                    <span>{dtype}</span>
                  </li>
                ))}
              </ul>

              <p className="panel-desc" style={{ marginTop: "0.75rem" }}>
                Numeric: {analysis.numeric_columns.join(", ") || "none"}
                <br />
                Categorical: {analysis.categorical_columns.join(", ") || "none"}
              </p>

              <button onClick={handleClean} className="btn btn-primary">
                Clean data
              </button>
            </div>
          </div>
        )}

        {/* Stage 04 — Cleaning Results */}
        {cleaning && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">04</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 04</p>
              <h2 className="panel-title">Cleaning results</h2>

              <div className="readout-grid">
                <div className="readout">
                  <div className="readout-label">Duplicates removed</div>
                  <div className="readout-value">{cleaning.duplicates_removed}</div>
                </div>
                <div className="readout">
                  <div className="readout-label">Rows after cleaning</div>
                  <div className="readout-value">{cleaning.num_rows_after_cleaning}</div>
                </div>
              </div>

              <p className="panel-desc">Cleaned file: {cleaning.cleaned_filename}</p>
              <p className="panel-desc">
                Converted to numeric:{" "}
                {cleaning.columns_converted_to_numeric.length > 0
                  ? cleaning.columns_converted_to_numeric.join(", ")
                  : "none"}
              </p>

              <ul className="kv-list">
                {Object.entries(cleaning.missing_values_filled).map(([column, info]) => (
                  <li key={column}>
                    <span>{column}</span>
                    <span>
                      {info.count_filled} filled with {info.filled_with}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Stage 05 — Statistics */}
        {statistics && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">05</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 05</p>
              <h2 className="panel-title">Statistics</h2>

              {Object.entries(statistics.statistics).map(([column, stats]) => (
                <div key={column} style={{ marginBottom: "1rem" }}>
                  <p className="panel-desc" style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {column}
                  </p>
                  <div className="readout-grid">
                    <div className="readout">
                      <div className="readout-label">Mean</div>
                      <div className="readout-value">{stats.mean.toFixed(2)}</div>
                    </div>
                    <div className="readout">
                      <div className="readout-label">Median</div>
                      <div className="readout-value">{stats.median.toFixed(2)}</div>
                    </div>
                    <div className="readout">
                      <div className="readout-label">Mode</div>
                      <div className="readout-value">
                        {stats.mode !== null ? stats.mode : "—"}
                      </div>
                    </div>
                    <div className="readout">
                      <div className="readout-label">Std dev</div>
                      <div className="readout-value">{stats.std_dev.toFixed(2)}</div>
                    </div>
                    <div className="readout">
                      <div className="readout-label">Min</div>
                      <div className="readout-value">{stats.min}</div>
                    </div>
                    <div className="readout">
                      <div className="readout-label">Max</div>
                      <div className="readout-value">{stats.max}</div>
                    </div>
                  </div>
                </div>
              ))}

              <p className="panel-desc" style={{ color: "var(--ink)", fontWeight: 600 }}>
                Correlation matrix
              </p>
              <table className="data-table">
                <thead>
                  <tr>
                    <th></th>
                    {Object.keys(statistics.correlation).map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(statistics.correlation).map(([rowCol, values]) => (
                    <tr key={rowCol}>
                      <td style={{ color: "var(--signal)" }}>{rowCol}</td>
                      {Object.values(values).map((value, index) => (
                        <td key={index}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Stage 06 — Charts */}
        {analysis && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">06</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 06</p>
              <h2 className="panel-title">Charts</h2>

              <div className="row">
                <select
                  className="select"
                  value={selectedChartType}
                  onChange={(e) => setSelectedChartType(e.target.value)}
                >
                  <option value="histogram">Histogram</option>
                  <option value="bar">Bar chart</option>
                  <option value="pie">Pie chart</option>
                </select>

                <select
                  className="select"
                  value={selectedColumn}
                  onChange={(e) => setSelectedColumn(e.target.value)}
                >
                  <option value="">Choose a column</option>
                  {analysis.column_names.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>

                <button onClick={fetchChart} className="btn btn-primary">
                  Generate chart
                </button>
              </div>

              {chartData && (
                <div className="chart-wrap">
                  <Plot
                    data={chartData.data}
                    layout={chartData.layout}
                    style={{ width: "100%" }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stage 07 — AI Insights */}
        {cleaning && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">07</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 07</p>
              <h2 className="panel-title">AI insights</h2>
              <button onClick={fetchInsights} disabled={loadingInsights} className="btn btn-primary">
                {loadingInsights ? "Generating..." : "Generate AI insights"}
              </button>

              {insights && <div className="insight-text">{insights}</div>}
            </div>
          </div>
        )}

        {/* Stage 08 — Chat */}
        {cleaning && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">08</div>
              <div className="stage-line" />
            </div>
            <div className="panel">
              <p className="panel-header">Stage 08</p>
              <h2 className="panel-title">Chat with your dataset</h2>

              <div className="row">
                <input
                  type="text"
                  className="input"
                  value={chatQuestion}
                  onChange={(e) => setChatQuestion(e.target.value)}
                  placeholder="e.g. What is the average quantity?"
                  style={{ minWidth: "280px", flex: 1 }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") askQuestion();
                  }}
                />
                <button onClick={askQuestion} disabled={loadingChat} className="btn btn-primary">
                  {loadingChat ? "Thinking..." : "Ask"}
                </button>
              </div>

              <div className="chat-log">
                {chatHistory.map((entry, index) => (
                  <div key={index} className="chat-entry">
                    <p className="chat-q">Q: {entry.question}</p>
                    {entry.error ? (
                      <p className="chat-error">{entry.error}</p>
                    ) : (
                      <>
                        <p className="chat-expr">
                          Expression: <code>{entry.expression}</code>
                        </p>
                        <p className="chat-answer">
                          {typeof entry.answer === "object"
                            ? JSON.stringify(entry.answer)
                            : String(entry.answer)}
                        </p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Stage 09 — Report */}
        {cleaning && (
          <div className="stage active">
            <div className="stage-rail-col">
              <div className="stage-marker">09</div>
            </div>
            <div className="panel">
              <p className="panel-header">Stage 09</p>
              <h2 className="panel-title">Report</h2>
              <p className="panel-desc">
                Export a PDF summarizing the dataset, statistics, a chart, and AI insights.
              </p>
              <button onClick={downloadReport} className="btn btn-primary">
                Download PDF report
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;