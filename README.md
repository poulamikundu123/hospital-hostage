# Hospital_hostage

> **Empowering patients and families with clarity, confidence, and better bedside conversations.**



---

## 📌 The Problem
When a loved one is hospitalized, families are thrust into an overwhelming, high-stress environment dominated by complex medical jargon, opaque terminology, confusing lab results, complex medication updates, and sudden insurance pre-authorization denials. Patients and their families often feel like "hostages" to an intimidating healthcare system—unable to understand clinical decisions, unsure what questions to ask, and disconnected from family members waiting at home for updates.

<p align="center">
  <img src="./docs/assets/problem.jpg" alt="The Problem" width="600" />
</p>

---

## 💡 The Solution: Hospital_hostage
**Hospital_hostage** is an empathetic, AI-powered companion designed to demystify the hospital stay. It translates complex, real-time medical updates into simple, actionable information, prepares patients for structured bedside discussions with their care team, and maintains a shared family feed so that everyone stays aligned.

**Key Principles:**
*   **Explain, Not Diagnose:** Demystify charts and documents without providing medical diagnoses or replacing professional clinical judgment.
*   **Assist, Not Replace:** Empower families to collaborate productively with doctors and nurses rather than challenge them.
*   **Human in the Loop:** Focus on generating bedside scripts, questions, and drafts to be reviewed and delivered by humans.
*   **Clarity Over Complexity:** Keep interfaces accessible, reassuring, and completely jargon-free.

---

## 🛠️ Architecture & Agent Workflow

The system is structured as a React client communicating with a Node.js Express server powered by Google Gemini AI.

### Architecture Diagram
<p align="center">
  <img src="./docs/assets/architecture.jpg" alt="Architecture Diagram" width="700" />
</p>

### Project Workflow
<p align="center">
  <img src="./docs/assets/workflow.jpg" alt="Project Workflow" width="700" />
</p>
### Core Components

1.  **Frontend (React + Tailwind CSS + Vite):**
    *   **Dashboard View:** Gives an overview of the patient's room, attending doctor, primary diagnosis, and recent updates.
    *   **Interpreter/Chat Interface:** Allows users to paste clinical text, type questions, or upload transcripts.
    *   **Specialist Tabs:** Separate tabs for tracking translated Labs, Active Medications, Insurance Disputes, and Patient Rights.
    *   **Shared Family Feed:** A central, chronological feed presenting Simplified-for-Family updates and recommendations.

2.  **Backend (Node.js + Express + TypeScript):**
    *   **CORS & Secure Headers:** Configured for separate local/production hosting.
    *   **Multi-Agent Router (Orchestrator):** Classifies incoming notes or voice transcripts and coordinates processing with the correct specialized sub-agent.
    *   **In-Memory Session Database:** Isolates patient state per user session (using `X-User-Email` headers).

3.  **Google Gemini AI Layer:**
    *   **Orchestrator Agent:** Categorizes queries (`lab`, `medication`, `insurance`, `rights`, `general`) and maps context.
    *   **Lab Translator Agent:** Translates values (e.g. WBC, Lactate) and generates 3 clear doctor-ready questions.
    *   **Medication Companion Agent:** Outlines drug purpose, warnings, and alerts pharmacists/nurses to potential interactions.
    *   **Insurance Draft Agent:** Automatically drafts expedited appeal letters (citing Milliman Care Guidelines, EMTALA emergency guidelines, etc.) for pre-authorization denials.
    *   **Rights & Resources Agent:** Formulates bedside scripts for refusing discharge, requesting second opinions, or asserting patient rights.

---

## 🚀 Setup & Installation Instructions

The project is divided into two separate directories: `frontend` (Vite + React) and `backend` (Express + TypeScript).

### Prerequisites
*   [Node.js](https://nodejs.org/) (v18 or higher)
*   An npm package manager
*   A **Google Gemini API Key** (Set via `GEMINI_API_KEY` environment variable)

---

### 1. Backend Setup

1.  Navigate to the `backend` folder:
    ```bash
    cd backend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Create a `.env` file from the example:
    ```bash
    cp .env.example .env
    ```
4.  Configure your environment variables in `.env`:
    ```env
    GEMINI_API_KEY="your_gemini_api_key_here"
    ```
5.  Start the backend development server (runs on `http://localhost:3000`):
    ```bash
    npm run dev
    ```

---

### 2. Frontend Setup

1.  Navigate to the `frontend` folder:
    ```bash
    cd ../frontend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the frontend development server (runs on `http://localhost:5173`):
    ```bash
    npm run dev
    ```
4.  Vite is configured with a development proxy that automatically forwards any calls from `/api` to the backend running at `http://localhost:3000`.

---

## 📦 Production Build & Deployment

To deploy the app as a single unified service:

1.  Build the frontend client:
    ```bash
    cd frontend
    npm run build
    ```
    This outputs static assets into the `frontend/dist/` directory.

2.  Build and run the backend server:
    ```bash
    cd ../backend
    npm run build
    npm start
    ```
    The backend server will detect `process.env.NODE_ENV === "production"`, compile TypeScript files to `backend/dist/server.js`, and automatically serve the built static assets from `frontend/dist/` at the port configured.
