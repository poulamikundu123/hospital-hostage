import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import cors from "cors";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lazy initialize Gemini API client
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    console.log("Gemini client successfully initialized.");
  } catch (error) {
    console.error("Failed to initialize Gemini client:", error);
  }
} else {
  console.warn("GEMINI_API_KEY environment variable is not defined. AI features will run in mock mode.");
}

const app = express();
app.use(cors());
app.use(express.json());

// In-Memory Database for Case State
interface PatientInfo {
  name: string;
  age: number;
  room: string;
  hospitalName: string;
  attendingDoctor: string;
  insuranceProvider: string;
  planType: string;
  primaryDiagnosis: string;
}

interface LabResult {
  id: string;
  date: string;
  testName: string;
  value: string;
  referenceRange: string;
  unit: string;
  status: "Normal" | "High" | "Low" | "Critical";
  interpretation: string;
  implications: string;
  doctorQuestions: string[];
  familySimplified: string;
}

interface Medication {
  id: string;
  name: string;
  dose: string;
  frequency: string;
  startedDate: string;
  purpose: string;
  criticalWarnings: string;
  questionsForNurse: string[];
  familySimplified: string;
  status: "Active" | "Completed";
}

interface InsuranceDispute {
  id: string;
  procedure: string;
  code: string;
  deniedDate: string;
  reason: string;
  estimatedCost: number;
  clinicalArguments: string;
  appealLetter: string;
  familySimplified: string;
  status: "Denied" | "Appealing" | "Approved" | "Settled";
}

interface RightsCase {
  id: string;
  category: string;
  userQuery: string;
  legalBasis: string;
  bedsideScript: string;
  strategy: string;
  familySimplified: string;
}

interface TimelineEvent {
  id: string;
  timestamp: string;
  author: "Patient" | "Nurse" | "Doctor" | "Advocate Agent" | "Family System";
  category: "General" | "Lab" | "Medication" | "Insurance" | "Rights";
  title: string;
  description: string;
  simplifiedForFamily: string;
  recommendations: string[];
}

interface CaseState {
  patient: PatientInfo;
  labs: LabResult[];
  medications: Medication[];
  insuranceDisputes: InsuranceDispute[];
  rightsCases: RightsCase[];
  timeline: TimelineEvent[];
}

// Default High-Fidelity Demo Case State
const createInitialCaseState = (): CaseState => ({
  patient: {
    name: "Sarah Chen",
    age: 34,
    room: "412-B (North Pavilion)",
    hospitalName: "Metro General Medical Center",
    attendingDoctor: "Dr. Robert Vance (Internal Medicine)",
    insuranceProvider: "BlueShield Advantage",
    planType: "PPO Platinum Plus",
    primaryDiagnosis: "Acute Abdominal Pain, Suspected Appendicitis vs Severe Gastroenteritis"
  },
  labs: [
    {
      id: "lab-1",
      date: "2026-07-04T14:30:00Z",
      testName: "WBC (White Blood Cell Count)",
      value: "16.8",
      referenceRange: "4.5 - 11.0",
      unit: "x10^3/uL",
      status: "High",
      interpretation: "Significant elevation in white blood cells, indicating an active immune response to an infection or severe inflammation in the body.",
      implications: "The clinical team is highly concerned about an localized infectious process, such as appendicitis. They will likely push for urgent diagnostic imaging (CT scan) or starting IV antibiotics rather than simple discharge.",
      doctorQuestions: [
        "Given the WBC is at 16.8, does this rule out standard gastroenteritis and make appendicitis the primary suspect?",
        "Are we going to repeat this count in 6 hours to check the trajectory before deciding on surgery?",
        "If we start IV antibiotics, what is our target WBC threshold before we transition to oral medications?"
      ],
      familySimplified: "Sarah's white blood cell count is quite high (16.8, normal is below 11). This is her body's alarm system fighting off inflammation or a potential infection. The doctors are focusing heavily on appendicitis, which is why she is staying in the room and won't be discharged right away."
    },
    {
      id: "lab-2",
      date: "2026-07-04T14:30:00Z",
      testName: "Lactate, Blood",
      value: "2.4",
      referenceRange: "0.5 - 2.2",
      unit: "mmol/L",
      status: "High",
      interpretation: "Mildly elevated lactic acid levels. Lactate rises when tissues aren't getting enough oxygen or when there is systemic stress/hypoperfusion.",
      implications: "This suggests early systemic stress. In the context of abdominal pain and high white count, doctors will want to infuse IV fluids rapidly to prevent sepsis or dehydration.",
      doctorQuestions: [
        "Since my lactate is elevated at 2.4, does this indicate early signs of sepsis or severe dehydration?",
        "Are we administering a specific volume of IV fluids (e.g. 30mL/kg) to flush this out, and when will we retest?"
      ],
      familySimplified: "Sarah's lactate level is slightly elevated (2.4, normal is up to 2.2). This means her body is under stress, likely from dehydration. The nurses are running extra IV fluids through her line to help support her organs and flush out her system."
    }
  ],
  medications: [
    {
      id: "med-1",
      name: "Morphine Sulfate",
      dose: "2mg",
      frequency: "Every 4 hours IV PRN (As Needed)",
      startedDate: "2026-07-04T15:00:00Z",
      purpose: "Powerful opioid pain reliever used to manage severe acute abdominal pain while diagnostic workup is completed.",
      criticalWarnings: "Can cause severe respiratory depression (slowed breathing), extreme drowsiness, and low blood pressure. It can also mask abdominal tenderness, making it harder for surgeons to feel if the appendix has ruptured.",
      questionsForNurse: [
        "Since she's also getting Zofran, should we watch for extra drowsiness or slowed breathing?",
        "How often will her oxygen and breathing rate be checked while she's on this?"
      ],
      familySimplified: "Given IV Morphine (2mg) for her intense pain. It is working well, but it makes her very drowsy. The nurses are keeping an eye on her breathing rate as a precaution.",
      status: "Active"
    },
    {
      id: "med-2",
      name: "Zofran (Ondansetron)",
      dose: "4mg",
      frequency: "Every 8 hours IV PRN",
      startedDate: "2026-07-04T15:15:00Z",
      purpose: "Preventative medication given to block signals in the body that cause severe nausea and vomiting.",
      criticalWarnings: "Can cause headache, constipation, or a rare heart rhythm variation (QT prolongation) when combined with other medications.",
      questionsForNurse: [
        "Does Zofran add to the drowsiness she's already feeling from the Morphine?"
      ],
      familySimplified: "Given IV Zofran for nausea. This is helping keep her stomach calm so she doesn't throw up while waiting for tests.",
      status: "Active"
    }
  ],
  insuranceDisputes: [
    {
      id: "ins-1",
      procedure: "Abdomen & Pelvis CT Scan with IV Contrast",
      code: "CPT 74177",
      deniedDate: "2026-07-04T16:00:00Z",
      reason: "Prior Authorization Denied. Insurance claims peer-to-peer review is required or a trial of oral contrast / conservative monitoring first is necessary.",
      estimatedCost: 3850,
      clinicalArguments: "An acute abdomen with high fever, WBC of 16.8, and lactate of 2.4 represents a surgical emergency where waiting for oral contrast trial or peer-to-peer review violates the Emergency Medical Treatment and Labor Act (EMTALA) and standard of care for suspected acute appendicitis. Delays can lead to cecal perforation, peritonitis, and septic shock.",
      appealLetter: `DATE: July 4, 2026
TO: BlueShield Advantage Prior Authorization Appeals
RE: URGENT EXPEDITED CLINICAL APPEAL FOR PRIOR AUTHORIZATION DENIAL
PATIENT: Sarah Chen
POLICY ID: BS-99321-04
DATE OF BIRTH: 11/14/1991
FACILITY: Metro General Medical Center
ORDERED SERVICE: CPT 74177 - CT Scan Abdomen and Pelvis with Contrast

To Whom It May Concern,

This is a formal, expedited clinical appeal contesting the denial of pre-authorization for CPT 74177 (CT Abdomen and Pelvis with Contrast) ordered for patient Sarah Chen, currently admitted in Room 412-B at Metro General Medical Center with a presentation of suspected acute appendicitis.

CLINICAL DETERMINATION OF MEDICAL NECESSITY:
1. EMERGENCY CRITERIA: The patient presents with clinical signs of an acute surgical abdomen, including localized right lower quadrant pain, high-grade fever, severe nausea, leukocytosis (WBC 16.8 x 10^3/uL), and elevated blood lactate (2.4 mmol/L). 
2. STANDARD OF CARE COMPLIANCE: A CT scan is the gold standard diagnostic tool required immediately to confirm or rule out acute appendicitis vs. diverticulitis vs. cecal perforation. 
3. IMMEDIATE RISK OF DELAY: Requiring conservative monitoring or outpatient referral for an active surgical emergency is a direct violation of clinical safety. Delayed diagnostic scanning carries an unacceptably high risk of appendix rupture, localized peritonitis, abdominal sepsis, and septic shock. Under Milliman Care Guidelines (MCG) for Acute Abdominal Pain (M-05), advanced imaging is indicated immediately for acute presentations with systemic inflammatory response.

We respectfully request an expedited peer-to-peer review given the acuity of this presentation, and ask that the treating physician be contacted directly to discuss the clinical picture. We would appreciate a response as soon as possible given the time-sensitive nature of the diagnostic question, and are happy to provide any additional documentation needed.

Sincerely,
Sarah Chen (Patient) — Draft prepared with Hospital_hostage, for review before sending`,
      familySimplified: "The insurance company initially denied pre-authorization for Sarah's abdominal CT scan pending further review. We've prepared a draft appeal letter requesting an expedited peer-to-peer review, which we'll review with the hospital's billing team before sending.",
      status: "Appealing"
    }
  ],
  rightsCases: [
    {
      id: "right-1",
      category: "Refusing Discharge",
      userQuery: "The doctor said if the CT is negative I can go home, but my pain is still an 8/10 and I feel too dizzy to stand. Can I refuse to leave?",
      legalBasis: "General background: hospitals typically have a Patient Bill of Rights and a discharge planning process that includes the right to ask questions about a discharge plan. This is general information, not legal advice for this specific situation.",
      bedsideScript: "Dr. Vance, I still have significant pain — around an 8 out of 10 — and I feel dizzy when I try to stand. Before I'm discharged, could we talk through what's causing that and whether it makes sense to wait until it's better controlled?",
      strategy: "If you'd like a second opinion on the discharge timing, you can ask to speak with the hospital's Patient Advocate or Case Management team — they're there to help with exactly this kind of question.",
      familySimplified: "The doctor mentioned Sarah might go home soon, but she's still in a lot of pain and feeling dizzy. We asked clear questions about the discharge plan, and the care team is taking another look before deciding next steps."
    }
  ],
  timeline: [
    {
      id: "time-1",
      timestamp: "2026-07-04T14:15:00Z",
      author: "Patient",
      category: "General",
      title: "Admitted to Room 412-B",
      description: "Admitted from ER after presenting with severe lower abdominal pain and fever.",
      simplifiedForFamily: "Sarah has been moved out of the busy ER hallway and into a dedicated room, Room 412-B in the North Pavilion.",
      recommendations: ["Keep her warm with extra blankets", "Make sure the nurse hooks up the call button close to her hand"]
    },
    {
      id: "time-2",
      timestamp: "2026-07-04T14:45:00Z",
      author: "Advocate Agent",
      category: "Lab",
      title: "Lab Results Translated: High WBC & Lactate",
      description: "WBC analyzed at 16.8 (Infection indicator), Lactate at 2.4 (Body stress indicator).",
      simplifiedForFamily: "First lab results came back. Her infection markers and body stress levels are high. This confirms she has real internal inflammation, which is why they are ruling out minor bugs.",
      recommendations: ["Ask the nurse: 'Since her lactate is 2.4, are we giving extra IV fluids?'", "Ask the doctor whether they're currently leaning toward appendicitis or gastroenteritis, and why."]
    },
    {
      id: "time-3",
      timestamp: "2026-07-04T15:30:00Z",
      author: "Nurse",
      category: "Medication",
      title: "IV Morphine and Zofran Administered",
      description: "Administered Morphine 2mg and Zofran 4mg for severe pain and nausea.",
      simplifiedForFamily: "Sarah was given strong pain medicine (IV Morphine) and nausea medicine. She is resting easier now, but she's going to be very sleepy.",
      recommendations: ["Check her breathing rate (should be above 12 breaths/minute)", "Remind the doctor not to do abdominal exams only when she is fully sedated, as we need an accurate physical assessment."]
    },
    {
      id: "time-4",
      timestamp: "2026-07-04T16:15:00Z",
      author: "Advocate Agent",
      category: "Insurance",
      title: "CT Scan Denied: Expedited Appeal Sent",
      description: "CT Scan pre-authorization denied by BlueShield. Custom CPT clinical dispute generated and pushed.",
      simplifiedForFamily: "The insurance tried to deny her vital CT Scan. The Patient Advocate drafted a fast clinical appeal citing emergency patient rights, and the hospital is moving forward with the scan anyway under EMTALA emergency rules.",
      recommendations: ["Tell the CT Tech: 'We are aware of the insurance issue, but the doctor stated this is an emergency. Please perform the scan under EMTALA emergency guidelines.'"]
    }
  ]
});

// Active Case states in memory map
const casesMap: { [email: string]: CaseState } = {};

function createCleanCaseState(email: string): CaseState {
  return {
    patient: {
      name: email.split("@")[0].charAt(0).toUpperCase() + email.split("@")[0].slice(1),
      age: 35,
      room: "TBD",
      hospitalName: "Select Facility",
      attendingDoctor: "TBD",
      insuranceProvider: "TBD",
      planType: "TBD",
      primaryDiagnosis: "No active diagnosis. Log a bedside update to analyze."
    },
    labs: [],
    medications: [],
    insuranceDisputes: [],
    rightsCases: [],
    timeline: [
      {
        id: `time-init-${Date.now()}`,
        timestamp: new Date().toISOString(),
        author: "Advocate Agent",
        category: "General",
        title: "Advocate Agent Initialized",
        description: "Welcome to your bedside advocate workspace. Log lab results, medications, denials, or voice commands to populate your console.",
        simplifiedForFamily: "Bedside advocate system online and ready to translate clinical details.",
        recommendations: ["Log your first medication or lab panel in the tabs above", "Speak or paste clinical updates into the Interpreter tab"]
      }
    ]
  };
}

function getCaseForUser(req: express.Request): CaseState {
  const emailHeader = req.headers["x-user-email"] as string;
  const email = (emailHeader || "patient@example.com").toLowerCase();
  
  if (!casesMap[email]) {
    if (email === "patient@example.com") {
      casesMap[email] = createInitialCaseState();
    } else {
      casesMap[email] = createCleanCaseState(email);
    }
  }
  return casesMap[email];
}

// Helper to interact with Gemini
async function callGeminiAgent(prompt: string, systemInstruction: string, jsonSchema?: any): Promise<string> {
  if (!ai) {
    // Fallback Mock responses for local development when API key is missing
    console.log("Gemini run in MOCK mode due to missing key.");
    return generateMockResponse(prompt);
  }

  try {
    const config: any = {
      systemInstruction: systemInstruction,
      temperature: 0.2,
    };

    if (jsonSchema) {
      config.responseMimeType = "application/json";
      config.responseSchema = jsonSchema;
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: config
    });

    return response.text || "{}";
  } catch (error) {
    console.error("Gemini call error:", error);
    return generateMockResponse(prompt);
  }
}

// Fallback Mock Generator to ensure full robustness even with bad keys
function generateMockResponse(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("wbc") || p.includes("lab") || p.includes("bilirubin") || p.includes("hemoglobin")) {
    return JSON.stringify({
      testName: "Lab Result",
      value: "Detected",
      status: "High",
      interpretation: "This is an elevated lab value indicating systemic response or metabolic strain.",
      implications: "The clinical team will monitor this closely to confirm infectious progression or organ stress.",
      doctorQuestions: [
        "What specific protocol are we initiating to correct this deviation?",
        "When is the repeat blood draw scheduled?",
        "Could this result be an artifact of active fluid resuscitation?"
      ],
      familySimplified: "We analyzed the new lab results. Some markers are elevated, signaling her body is working hard to fight off stress. The doctors are tracking this closely and adjusting fluids."
    });
  } else if (p.includes("medication") || p.includes("drug") || p.includes("pill") || p.includes("nurse brought")) {
    return JSON.stringify({
      medicationType: "Acute Therapeutic Agent",
      purpose: "Commonly used to manage symptoms during active treatment; ask the care team how it applies here.",
      criticalWarnings: "General side effects can include drowsiness, nausea, or lightheadedness — mention anything unusual to the nurse.",
      questionsForNurse: ["Could this interact with her other current medications?", "What side effects should we tell you about right away?"],
      familySimplified: "A new medication has been started to help keep her comfortable. The nurses are monitoring her closely."
    });
  } else if (p.includes("denied") || p.includes("insurance") || p.includes("pre-auth") || p.includes("cpt")) {
    return JSON.stringify({
      estimatedRealBill: 2450,
      clinicalArguments: "Consider asking your doctor to note the specific symptoms and findings that support the medical necessity of this procedure.",
      appealLetter: `DATE: July 4, 2026\nTO: Insurance Appeals Division\nRE: Request for reconsideration.\n\nWe are requesting reconsideration of the denial for this procedure and would appreciate an expedited review given the clinical circumstances. Please let us know what additional documentation would help. — Draft for review before sending.`,
      familySimplified: "The insurer raised a question about pre-authorization. We've prepared a draft appeal for the family to review and send."
    });
  } else if (p.includes("rights") || p.includes("discharge") || p.includes("opinion") || p.includes("refuse")) {
    return JSON.stringify({
      legalBasis: "General background: most hospitals have a Patient Bill of Rights and a Patient Relations or Patient Advocate office that can help with questions like this.",
      bedsideScript: "I'd like to better understand the plan here — could we talk through it, and would it be reasonable to get a second opinion before moving forward?",
      strategy: "Consider reaching out to the hospital's Patient Advocate or Patient Relations department — they can help clarify options and next steps.",
      familySimplified: "We asked some clarifying questions about the care plan and are looking into getting a second opinion to feel more confident moving forward."
    });
  } else {
    return JSON.stringify({
      category: "General",
      reply: "The orchestrator has processed your query. The clinical advocate recommends requesting immediate doctor clarification regarding active symptoms.",
      familySimplified: "Sarah is being carefully monitored. We've raised questions about her symptoms to ensure she gets stable attention."
    });
  }
}

// REST API Endpoints

// Get Active Case State
app.get("/api/case", (req, res) => {
  const activeCase = getCaseForUser(req);
  res.json(activeCase);
});

// Reset Case State to initial high-fidelity demo
app.post("/api/case/reset", (req, res) => {
  const email = ((req.headers["x-user-email"] as string) || "patient@example.com").toLowerCase();
  if (email === "patient@example.com") {
    casesMap[email] = createInitialCaseState();
  } else {
    casesMap[email] = createCleanCaseState(email);
  }
  res.json({ status: "success", message: "Case reset to default state.", activeCase: casesMap[email] });
});

// Update Patient Information
app.post("/api/case/update-patient", (req, res) => {
  const activeCase = getCaseForUser(req);
  const { name, age, room, hospitalName, attendingDoctor, insuranceProvider, planType, primaryDiagnosis } = req.body;
  activeCase.patient = {
    name: name || activeCase.patient.name,
    age: Number(age) || activeCase.patient.age,
    room: room || activeCase.patient.room,
    hospitalName: hospitalName || activeCase.patient.hospitalName,
    attendingDoctor: attendingDoctor || activeCase.patient.attendingDoctor,
    insuranceProvider: insuranceProvider || activeCase.patient.insuranceProvider,
    planType: planType || activeCase.patient.planType,
    primaryDiagnosis: primaryDiagnosis || activeCase.patient.primaryDiagnosis
  };
  
  // Log event
  activeCase.timeline.unshift({
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Advocate Agent",
    category: "General",
    title: "Patient File Updated",
    description: `Demographics and clinical profile updated for patient ${activeCase.patient.name}.`,
    simplifiedForFamily: `Patient records updated. Care plan is focused on: ${activeCase.patient.primaryDiagnosis}.`,
    recommendations: ["Ensure the room whiteboard is updated with the current nurse's name."]
  });

  res.json({ status: "success", activeCase });
});

// POST: Add and Translate Lab Results
app.post("/api/case/add-lab", async (req, res) => {
  const activeCase = getCaseForUser(req);
  const { testName, value, referenceRange, unit } = req.body;
  if (!testName || !value) {
    return res.status(400).json({ error: "Test name and value are required." });
  }

  // Determine standard status
  let status: "Normal" | "High" | "Low" | "Critical" = "Normal";
  if (referenceRange) {
    const parts = referenceRange.split("-").map(p => parseFloat(p.trim()));
    const val = parseFloat(value);
    if (parts.length === 2 && !isNaN(val)) {
      if (val < parts[0]) status = "Low";
      if (val > parts[1]) status = "High";
      // Simulate Critical
      if (status === "High" && val > parts[1] * 1.5) status = "Critical";
    }
  }

  const systemInstruction = `You are the Lab Translator Agent, part of the Hospital_hostage Companion System.
Your goal is to translate complex laboratory results into plain, accessible language for a patient or family member who isn't medically trained.
Analyze the provided lab, its value, unit, reference range, and diagnostic context.
Provide:
1. A short, accurate explanation of what this specific number generally means, in plain language.
2. General educational context for why a care team might monitor a value like this (framed as background information, never as a claim about what a specific doctor is thinking or planning).
3. Exactly THREE clear, respectful questions the patient or family could ask their doctor or nurse to better understand this result.
4. A warm, simple, jargon-free summary of 1-2 sentences for the patient's family member waiting at home (familySimplified), which explains the situation clearly without inducing panic, yet keeping them fully in the loop.

IMPORTANT: This is not medical advice and you are not diagnosing. Never assert what a specific clinical team is thinking or about to do. Frame everything as "context to understand" and "questions to ask," and defer all interpretation to the treating clinicians.

You must respond in strict JSON matching the schema:
{
  "testName": "string",
  "value": "string",
  "status": "Normal | High | Low | Critical",
  "interpretation": "string",
  "implications": "string",
  "doctorQuestions": ["string"],
  "familySimplified": "string"
}`;

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      testName: { type: Type.STRING },
      value: { type: Type.STRING },
      status: { type: Type.STRING, description: "Normal, High, Low, or Critical" },
      interpretation: { type: Type.STRING },
      implications: { type: Type.STRING },
      doctorQuestions: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      },
      familySimplified: { type: Type.STRING }
    },
    required: ["testName", "value", "status", "interpretation", "implications", "doctorQuestions", "familySimplified"]
  };

  const prompt = `Lab Test: ${testName}
Value: ${value} ${unit || ""}
Reference Range: ${referenceRange || "None provided"}
Patient's Primary Suspected Diagnosis: ${activeCase.patient.primaryDiagnosis}
Attending Clinical State: Elevated pain, active monitoring.`;

  const responseText = await callGeminiAgent(prompt, systemInstruction, jsonSchema);
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (e) {
    result = JSON.parse(generateMockResponse(prompt));
  }

  const labResult: LabResult = {
    id: `lab-${Date.now()}`,
    date: new Date().toISOString(),
    testName: result.testName || testName,
    value: result.value || value,
    referenceRange: referenceRange || "N/A",
    unit: unit || "",
    status: result.status || status,
    interpretation: result.interpretation,
    implications: result.implications,
    doctorQuestions: result.doctorQuestions || [],
    familySimplified: result.familySimplified
  };

  // Add to State
  activeCase.labs.unshift(labResult);

  // Add to Timeline for Family
  activeCase.timeline.unshift({
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Advocate Agent",
    category: "Lab",
    title: `Lab Translated: ${labResult.testName}`,
    description: `New lab value ${labResult.value} ${labResult.unit} is flagged as ${labResult.status}.`,
    simplifiedForFamily: labResult.familySimplified,
    recommendations: labResult.doctorQuestions
  });

  res.json({ status: "success", labResult, activeCase });
});

// POST: Add and Analyze Medications
app.post("/api/case/add-med", async (req, res) => {
  const activeCase = getCaseForUser(req);
  const { name, dose, frequency } = req.body;
  if (!name || !dose) {
    return res.status(400).json({ error: "Medication name and dose are required." });
  }

  // Get active meds for interactions
  const activeMedsList = activeCase.medications.filter(m => m.status === "Active").map(m => `${m.name} (${m.dose})`).join(", ");

  const systemInstruction = `You are the Medication Companion Agent, part of the Hospital_hostage Companion System.
Your job is to help a patient or family understand a newly started medication in plain language, and to prepare good questions for the nurse or pharmacist.
Analyze the medication name, dose, frequency, and current active medication list: [${activeMedsList}].

Provide:
1. The medication type / therapeutic class, in plain language (medicationType).
2. A general, educational explanation of why a drug like this is commonly used in a context like "${activeCase.patient.primaryDiagnosis}" (purpose). Frame this as general information, not a claim about this specific physician's reasoning.
3. Commonly known side effects that are worth being aware of (criticalWarnings) — general educational information, not a personalized medical assessment.
4. A list of specific questions the patient or family should ask the nurse or pharmacist about how this medication interacts with their current active medications: [${activeMedsList}] (questionsForNurse). Do NOT assert that interactions are safe or unsafe yourself — you are not a substitute for a pharmacist review.
5. A clear, reassuring, jargon-free 1-2 sentence family update (familySimplified) that explains what drug was given and that the care team is monitoring the patient.

IMPORTANT: This is educational information only, not medical advice. Never declare an interaction safe or dangerous — always route that judgment to a nurse or pharmacist via questionsForNurse.

You must respond in strict JSON matching the schema:
{
  "medicationType": "string",
  "purpose": "string",
  "criticalWarnings": "string",
  "questionsForNurse": ["string"],
  "familySimplified": "string"
}`;

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      medicationType: { type: Type.STRING },
      purpose: { type: Type.STRING },
      criticalWarnings: { type: Type.STRING },
      questionsForNurse: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      },
      familySimplified: { type: Type.STRING }
    },
    required: ["medicationType", "purpose", "criticalWarnings", "questionsForNurse", "familySimplified"]
  };

  const prompt = `New Med: ${name}
Dose: ${dose}
Frequency: ${frequency || "Once"}
Current Active Meds: ${activeMedsList || "None"}
Diagnosis: ${activeCase.patient.primaryDiagnosis}`;

  const responseText = await callGeminiAgent(prompt, systemInstruction, jsonSchema);
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (e) {
    result = JSON.parse(generateMockResponse(prompt));
  }

  const medResult: Medication = {
    id: `med-${Date.now()}`,
    name,
    dose,
    frequency: frequency || "Once",
    startedDate: new Date().toISOString(),
    purpose: result.purpose,
    criticalWarnings: result.criticalWarnings,
    questionsForNurse: result.questionsForNurse || [],
    familySimplified: result.familySimplified,
    status: "Active"
  };

  // Add to State
  activeCase.medications.unshift(medResult);

  // Add to Timeline for Family
  activeCase.timeline.unshift({
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Advocate Agent",
    category: "Medication",
    title: `Medication Watchdog: ${medResult.name} Started`,
    description: `Administering ${medResult.name} ${medResult.dose} (${medResult.frequency}).`,
    simplifiedForFamily: medResult.familySimplified,
    recommendations: [
      `Confirm with the nurse: 'Does this medication interact with her other active meds?'`,
      `Watch for side effects: ${medResult.criticalWarnings}`
    ]
  });

  res.json({ status: "success", medication: medResult, activeCase });
});

// POST: Fight Insurance Denials
app.post("/api/case/add-insurance-dispute", async (req, res) => {
  const activeCase = getCaseForUser(req);
  const { procedure, code, deniedReason, estimatedCost } = req.body;
  if (!procedure || !deniedReason) {
    return res.status(400).json({ error: "Procedure name and denied reason are required." });
  }

  const systemInstruction = `You are the Insurance Draft Assistant, part of the Hospital_hostage Companion System.
Your job is to help a patient or family draft a clear, well-organized appeal letter in response to an insurance denial, for them to review, edit, and send themselves (or hand to a hospital billing advocate).
Take the procedure name, CPT/billing code, insurance provider, plan type, and denied reason, and produce a helpful draft.

Provide:
1. A rough, clearly-labeled estimate of typical out-of-pocket cost ranges for this type of procedure (estimatedRealBill - default to estimatedCost if given; make clear this is a general estimate, not a bill).
2. Plain-language points (clinicalArguments) the patient could ask their doctor to confirm or expand on to support medical necessity — framed as "questions/points to raise with your doctor," not assertions of clinical fact.
3. A DRAFT appeal letter (appealLetter) the patient or family can review and personalize before sending. It should be clear, professional, and organized, referencing the procedure, code, and denial reason. It must NOT include threats, legal ultimatums, or claims of malpractice — it should politely and clearly request reconsideration and ask what additional documentation is needed.
4. A simplified 1-2 sentence update for the Family Feed (familySimplified) explaining that a draft appeal has been prepared for the family to review and send.

IMPORTANT: This is not legal or clinical advice. Always frame the letter as a draft for human review, never as an action already taken on the patient's behalf.

You must respond in strict JSON matching the schema:
{
  "estimatedRealBill": number,
  "clinicalArguments": "string",
  "appealLetter": "string",
  "familySimplified": "string"
}`;

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      estimatedRealBill: { type: Type.NUMBER },
      clinicalArguments: { type: Type.STRING },
      appealLetter: { type: Type.STRING },
      familySimplified: { type: Type.STRING }
    },
    required: ["estimatedRealBill", "clinicalArguments", "appealLetter", "familySimplified"]
  };

  const prompt = `Procedure Name: ${procedure}
CPT Billing Code: ${code || "N/A"}
Insurance Provider: ${activeCase.patient.insuranceProvider} (${activeCase.patient.planType})
Reason for Denial: ${deniedReason}
Estimated Cost: $${estimatedCost || "Unknown"}
Patient's Medical State: WBC ${activeCase.labs[0]?.value || "16.8"}, Diagnosis: ${activeCase.patient.primaryDiagnosis}`;

  const responseText = await callGeminiAgent(prompt, systemInstruction, jsonSchema);
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (e) {
    result = JSON.parse(generateMockResponse(prompt));
  }

  const dispute: InsuranceDispute = {
    id: `ins-${Date.now()}`,
    procedure,
    code: code || "CPT Code pending",
    deniedDate: new Date().toISOString(),
    reason: deniedReason,
    estimatedCost: result.estimatedRealBill || Number(estimatedCost) || 1200,
    clinicalArguments: result.clinicalArguments,
    appealLetter: result.appealLetter,
    familySimplified: result.familySimplified,
    status: "Appealing"
  };

  // Add to State
  activeCase.insuranceDisputes.unshift(dispute);

  // Add to Timeline for Family
  activeCase.timeline.unshift({
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Advocate Agent",
    category: "Insurance",
    title: `Insurance Denial Contested: ${dispute.procedure}`,
    description: `Expedited appeal generated for CPT ${dispute.code}. Estimated financial liability: $${dispute.estimatedCost}.`,
    simplifiedForFamily: dispute.familySimplified,
    recommendations: [
      "Review this draft appeal, then share it with the hospital's Billing/Case Manager for their input.",
      "Ask your care team what the recommended next step is while the appeal is pending."
    ]
  });

  res.json({ status: "success", dispute, activeCase });
});

// POST: Consult Patient Rights
app.post("/api/case/get-rights-advice", async (req, res) => {
  const activeCase = getCaseForUser(req);
  const { category, userQuery } = req.body;
  if (!category) {
    return res.status(400).json({ error: "Category is required." });
  }

  const systemInstruction = `You are the Rights & Resources Guide, part of the Hospital_hostage Companion System.
Your role is to help patients and families understand what general patient-rights resources exist and how to raise a concern clearly and calmly with their care team.
Analyze the user's issue or category (such as: Understanding a Discharge Plan, Requesting a Second Opinion, Requesting Medical Records, Raising a Safety Concern).

Provide:
1. General, educational background on relevant patient-rights concepts (legalBasis - e.g. that hospitals have Patient Bill of Rights policies, that CMS Conditions of Participation exist). Make clear this is general information, not legal advice for their specific situation.
2. A calm, respectful, plain-language script (bedsideScript) the patient or family could use to clearly express a concern or ask a question — never confrontational, never asserting legal conclusions on the patient's behalf.
3. Practical next steps (strategy) such as asking to speak with the hospital's Patient Advocate or Patient Relations department, who are trained to help with exactly this kind of situation.
4. A simplified 1-2 sentence family update (familySimplified) showing that the family raised their question calmly and knows what resources are available.

IMPORTANT: This is general information, not legal advice. Always encourage using the hospital's actual Patient Advocate/Patient Relations office for anything specific or urgent.

You must respond in strict JSON matching the schema:
{
  "legalBasis": "string",
  "bedsideScript": "string",
  "strategy": "string",
  "familySimplified": "string"
}`;

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      legalBasis: { type: Type.STRING },
      bedsideScript: { type: Type.STRING },
      strategy: { type: Type.STRING },
      familySimplified: { type: Type.STRING }
    },
    required: ["legalBasis", "bedsideScript", "strategy", "familySimplified"]
  };

  const prompt = `Rights Category: ${category}
User Bedside Question/Concern: ${userQuery || "I want to assert my rights in this room."}
Patient: ${activeCase.patient.name}, Room: ${activeCase.patient.room}
Current Diagnosis: ${activeCase.patient.primaryDiagnosis}`;

  const responseText = await callGeminiAgent(prompt, systemInstruction, jsonSchema);
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (e) {
    result = JSON.parse(generateMockResponse(prompt));
  }

  const rightsCase: RightsCase = {
    id: `right-${Date.now()}`,
    category,
    userQuery: userQuery || "General assertion of patient rights",
    legalBasis: result.legalBasis,
    bedsideScript: result.bedsideScript,
    strategy: result.strategy,
    familySimplified: result.familySimplified
  };

  // Add to State
  activeCase.rightsCases.unshift(rightsCase);

  // Add to Timeline for Family
  activeCase.timeline.unshift({
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Advocate Agent",
    category: "Rights",
    title: `Rights Consult: ${rightsCase.category}`,
    description: `Bedside script generated to handle: "${rightsCase.userQuery}".`,
    simplifiedForFamily: rightsCase.familySimplified,
    recommendations: [
      `Speak directly to the Charge Nurse or Patient Advocate using the BEDBOARD Script: "${rightsCase.bedsideScript}"`,
      `Request immediate chart documentation of your request.`
    ]
  });

  res.json({ status: "success", rightsCase, activeCase });
});

// POST: Global Orchestrator Agent (decides who speaks when, analyzes raw voice/text updates)
app.post("/api/case/orchestrate", async (req, res) => {
  const activeCase = getCaseForUser(req);
  const { query, author } = req.body;
  if (!query) {
    return res.status(400).json({ error: "Query or voice note transcript is required." });
  }

  const systemInstruction = `You are the Hospital_hostage Orchestrator Agent.
Your task is to listen to raw bedside updates, voice note transcripts, or family notes, and decide which specialized agent should help explain it.
You then coordinate a plain-language, informational response — never a clinical or legal determination.

You must categorize the input query into ONE of the following categories:
- "lab" (if referring to labs, numbers, wbc, blood counts, results, bilirubin, lactic, urine)
- "medication" (if referring to drugs, medication, pills, doses, nurse brought, IV fluids, morphine, heparin)
- "insurance" (if referring to denied pre-auth, billing, money, CPT codes, out of pocket costs, blue shield)
- "rights" (if referring to leaving the hospital, refusing care, doctor disappearing, second opinion, demands)
- "general" (if standard updates or reassuring logs)

You must respond in strict JSON matching the schema:
{
  "category": "lab | medication | insurance | rights | general",
  "agentTitle": "string",
  "reply": "string",
  "familySimplified": "string",
  "recommendations": ["string"]
}`;

  const jsonSchema = {
    type: Type.OBJECT,
    properties: {
      category: { type: Type.STRING, description: "Must be lab, medication, insurance, rights, or general" },
      agentTitle: { type: Type.STRING },
      reply: { type: Type.STRING, description: "Plain-language explanation and helpful context — informational only, never a clinical or legal determination." },
      familySimplified: { type: Type.STRING, description: "Reassuring, jargon-free 1-2 sentence timeline update for the family room." },
      recommendations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "2-3 highly-specific, action-oriented advocacy checklist items for the bedside."
      }
    },
    required: ["category", "agentTitle", "reply", "familySimplified", "recommendations"]
  };

  const prompt = `Bedside Input: "${query}"
Patient: ${activeCase.patient.name}, Diagnosis: ${activeCase.patient.primaryDiagnosis}
Attending Doctor: ${activeCase.patient.attendingDoctor}
Active Labs count: ${activeCase.labs.length}, Active Meds count: ${activeCase.medications.length}`;

  const responseText = await callGeminiAgent(prompt, systemInstruction, jsonSchema);
  let result;
  try {
    result = JSON.parse(responseText);
  } catch (e) {
    result = JSON.parse(generateMockResponse(prompt));
  }

  // Safe normalization for mock responses where category or reply may be undefined
  if (!result.category) {
    result.category = "general";
  }
  if (!result.agentTitle) {
    result.agentTitle = "Advocate Agent";
  }
  if (!result.reply) {
    result.reply = result.interpretation || result.familySimplified || "Bedside clinical context parsed.";
  }

  // Create timeline event from orchestrator coordination
  const eventId = `time-${Date.now()}`;
  const timelineEvent: TimelineEvent = {
    id: eventId,
    timestamp: new Date().toISOString(),
    author: author || "Advocate Agent",
    category: (result.category.charAt(0).toUpperCase() + result.category.slice(1)) as any,
    title: result.agentTitle || "Advocate Coordination",
    description: result.reply,
    simplifiedForFamily: result.familySimplified || "Care status updated at bedside.",
    recommendations: result.recommendations || result.doctorQuestions || []
  };

  activeCase.timeline.unshift(timelineEvent);

  // If it's a specific category, try to extract key components to keep active case states synchronized!
  // This makes the UI feel alive because typing "My WBC came back at 19.5" will automatically add it to the Lab Results list!
  if (result.category === "lab") {
    // Attempt parsing a structured lab from string using simple extractors or default to parsed query
    const wbcMatch = query.match(/(?:wbc|white blood|white cell)\s*(?:is|at|came back at|of)?\s*([0-9.]+)/i);
    const value = wbcMatch ? wbcMatch[1] : "Elevated";
    const name = query.substring(0, 30);
    
    // Auto insert lab
    activeCase.labs.unshift({
      id: `lab-${Date.now()}`,
      date: new Date().toISOString(),
      testName: name.length > 5 ? name : "Recent Blood Test",
      value: value,
      referenceRange: "Varies",
      unit: "",
      status: "High",
      interpretation: result.reply,
      implications: "Added via Patient bedside logs during advocate orchestration.",
      doctorQuestions: result.recommendations,
      familySimplified: result.familySimplified
    });
  } else if (result.category === "medication") {
    const medName = query.substring(0, 25);
    activeCase.medications.unshift({
      id: `med-${Date.now()}`,
      name: medName,
      dose: "Prescribed",
      frequency: "As directed",
      startedDate: new Date().toISOString(),
      purpose: result.reply,
      criticalWarnings: result.recommendations?.join("; ") || "Monitor closely and mention anything unusual to the nurse.",
      questionsForNurse: result.recommendations || [],
      familySimplified: result.familySimplified,
      status: "Active"
    });
  }

  res.json({
    status: "success",
    analysis: result,
    activeCase
  });
});

// POST: Add Family Support note directly
app.post("/api/case/add-family-note", (req, res) => {
  const activeCase = getCaseForUser(req);
  const { text, authorName } = req.body;
  if (!text) {
    return res.status(400).json({ error: "Text is required" });
  }

  const timelineEvent: TimelineEvent = {
    id: `time-${Date.now()}`,
    timestamp: new Date().toISOString(),
    author: "Family System",
    category: "General",
    title: `${authorName || "Family Member"} Message`,
    description: text,
    simplifiedForFamily: `${authorName || "Family member"} checked in: "${text}"`,
    recommendations: ["Ensure the patient's phone is fully charged", "Acknowledge check-in with a short text or tap"]
  };

  activeCase.timeline.unshift(timelineEvent);
  res.json({ status: "success", activeCase });
});


// Serve frontend static assets in production
if (process.env.NODE_ENV === "production") {
  const distPath = path.join(__dirname, "../../frontend/dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

const PORT = 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});