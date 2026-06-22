const reportDateInput = document.querySelector("#reportDate");
const messengerInput = document.querySelector("#messengerInput");
const jiraInput = document.querySelector("#jiraInput");
const reportOutput = document.querySelector("#reportOutput");
const apiKeyInput = document.querySelector("#apiKeyInput");
const apiKeyStatus = document.querySelector("#apiKeyStatus");
const saveApiKeyButton = document.querySelector("#saveApiKeyButton");
const deleteApiKeyButton = document.querySelector("#deleteApiKeyButton");
const loadSampleButton = document.querySelector("#loadSampleButton");
const localSampleButton = document.querySelector("#localSampleButton");
const aiReportButton = document.querySelector("#aiReportButton");
const copyButton = document.querySelector("#copyButton");
const resetButton = document.querySelector("#resetButton");
const toast = document.querySelector("#toast");

const API_KEY_STORAGE_NAME = "securex_api_key";
const OPENAI_MODEL = "gpt-5.5";
let toastTimer;

// 화면을 열었을 때 작성일을 오늘 날짜로 자동 설정합니다.
function setToday() {
  const today = new Date();
  const timezoneOffset = today.getTimezoneOffset() * 60000;
  reportDateInput.value = new Date(today.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

function showToast(message, type = "info") {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast is-visible ${type === "info" ? "" : `is-${type}`}`.trim();
  toastTimer = setTimeout(() => {
    toast.className = "toast";
  }, 2600);
}

function getSavedApiKey() {
  return localStorage.getItem(API_KEY_STORAGE_NAME) || "";
}

function updateApiKeyStatus() {
  const hasApiKey = Boolean(getSavedApiKey());
  apiKeyStatus.textContent = hasApiKey ? "API Key 설정됨" : "API Key 미설정";
  apiKeyStatus.classList.toggle("is-saved", hasApiKey);
}

function saveApiKey() {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    showToast("저장할 API Key를 입력해 주세요.", "warning");
    return;
  }

  localStorage.setItem(API_KEY_STORAGE_NAME, apiKey);
  apiKeyInput.value = "";
  updateApiKeyStatus();
  showToast("API Key가 저장되었습니다.");
}

function deleteApiKey() {
  localStorage.removeItem(API_KEY_STORAGE_NAME);
  apiKeyInput.value = "";
  updateApiKeyStatus();
  showToast("API Key가 삭제되었습니다.");
}

async function readTextFile(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`${path} 파일을 읽을 수 없습니다.`);
  }
  return response.text();
}

// 샘플 파일은 같은 폴더에 있는 원본 파일명을 그대로 사용합니다.
async function loadSampleData() {
  try {
    const [messengerText, jiraText] = await Promise.all([
      readTextFile("messenger_chat_sample.txt"),
      readTextFile("jira_task_sample.csv")
    ]);

    messengerInput.value = messengerText;
    jiraInput.value = jiraText;
    showToast("샘플 데이터가 입력 영역에 불러와졌습니다.");
  } catch (error) {
    showToast("샘플 파일을 불러오려면 로컬 웹 서버로 실행해 주세요.", "warning");
  }
}

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let insideQuote = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === '"' && insideQuote && nextChar === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      insideQuote = !insideQuote;
    } else if (char === "," && !insideQuote) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function parseJiraCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) {
    return [];
  }

  const headers = parseCsvLine(lines[0]).map((header) => header.replace(/^\uFEFF/, ""));
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return headers.reduce((task, header, index) => {
      task[header] = values[index] || "";
      return task;
    }, {});
  });
}

function groupTasksByStatus(tasks) {
  return tasks.reduce((groups, task) => {
    const status = task.status || "상태 미정";
    groups[status] = groups[status] || [];
    groups[status].push(task);
    return groups;
  }, {});
}

function summarizeMessenger(text) {
  const contentLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("="));

  return {
    lineCount: contentLines.length,
    preview: contentLines.slice(0, 5)
  };
}

function formatDate(date) {
  const timezoneOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

function getTomorrowDate(reportDate) {
  const baseDate = reportDate ? new Date(`${reportDate}T00:00:00`) : new Date();
  baseDate.setDate(baseDate.getDate() + 1);
  return formatDate(baseDate);
}

function formatTaskLine(task) {
  const ticketId = task.ticket_id || "티켓 없음";
  const title = task.title || "제목 없음";
  const owner = task.owner || "담당자 미정";
  const status = task.status || "상태 미정";
  const priority = task.priority || "우선순위 미정";
  const progress = task.progress || "진척도 미정";
  return `- [${ticketId}] ${title} / ${owner} / ${status} / ${priority} / ${progress}`;
}

function formatTaskList(tasks, emptyMessage) {
  if (tasks.length === 0) {
    return `- ${emptyMessage}`;
  }

  return tasks.map(formatTaskLine).join("\n");
}

function formatIssueTaskList(issueTasks, highPriorityTasks) {
  const lines = [];

  if (issueTasks.length > 0) {
    lines.push(...issueTasks.map(formatTaskLine));
  }

  highPriorityTasks.forEach((task) => {
    const alreadyIncluded = issueTasks.some((issueTask) => issueTask.ticket_id === task.ticket_id);
    if (!alreadyIncluded) {
      lines.push(`${formatTaskLine(task)}\n  참고: High 우선순위 업무로 별도 확인이 필요합니다.`);
    }
  });

  if (lines.length === 0) {
    return "- 대기, 이슈 또는 High 우선순위로 분류된 업무가 없습니다.";
  }

  return lines.join("\n");
}

function getMessengerMemoLines(text) {
  const issueKeywords = ["확인", "필요", "이슈", "장애", "오류", "실패", "모니터링", "고객", "내일"];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("="))
    .filter((line) => issueKeywords.some((keyword) => line.includes(keyword)))
    .slice(0, 5);
}

function buildLocalSampleReport() {
  const reportDate = reportDateInput.value || "작성일 미지정";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showToast("로컬 샘플 보고서를 만들려면 메신저 대화 또는 JIRA 업무 데이터를 입력해 주세요.", "warning");
    return;
  }

  const tasks = parseJiraCsv(jiraText);
  const messengerSummary = summarizeMessenger(messengerText);
  const tomorrowDate = getTomorrowDate(reportDateInput.value);
  const completedTasks = tasks.filter((task) => task.status === "완료");
  const activeTasks = tasks.filter((task) => ["진행 중", "모니터링"].includes(task.status));
  const waitingOrIssueTasks = tasks.filter((task) => {
    const status = task.status || "";
    const summary = `${task.issue_summary || ""} ${task.next_action || ""}`;
    return status.includes("대기") || status.includes("모니터링") || /오류|장애|실패|차단|확인 필요|오탐|미적용/.test(summary);
  });
  const highPriorityTasks = tasks.filter((task) => String(task.priority).toLowerCase() === "high");
  const tomorrowTasks = tasks.filter((task) => {
    const nextAction = task.next_action || "";
    return task.due_date === tomorrowDate || nextAction.includes("내일") || nextAction.includes("오전") || task.status !== "완료";
  });
  const messengerMemoLines = getMessengerMemoLines(messengerText);

  reportOutput.textContent = [
    "보고서 생성 방식: 로컬 샘플 생성",
    "안내: 이 보고서는 OpenAI API Key 없이 브라우저에서 입력 데이터를 간단히 분석해 생성한 임시 보고서입니다.",
    "",
    "[일일 업무 요약]",
    `- 작성일: ${reportDate}`,
    `- 전체 JIRA 업무: ${tasks.length}건`,
    `- 완료 업무: ${completedTasks.length}건`,
    `- 진행 중 업무: ${activeTasks.length}건`,
    `- 대기 또는 이슈 업무: ${waitingOrIssueTasks.length}건`,
    `- High 우선순위 업무: ${highPriorityTasks.length}건`,
    `- 메신저 참고 라인: ${messengerSummary.lineCount}건`,
    "",
    "[주요 완료 업무]",
    formatTaskList(completedTasks, "완료로 표시된 업무가 없습니다."),
    "",
    "[진행 중 업무]",
    formatTaskList(activeTasks, "진행 중 또는 모니터링 상태의 업무가 없습니다."),
    "",
    "[지연/이슈 사항]",
    formatIssueTaskList(waitingOrIssueTasks, highPriorityTasks),
    "",
    "[내일 예정 업무]",
    `- 내일 기준일: ${tomorrowDate}`,
    formatTaskList(tomorrowTasks, "내일 확인해야 할 업무가 없습니다."),
    "",
    "[지원 필요 사항]",
    highPriorityTasks.length > 0
      ? highPriorityTasks.map((task) => `- ${task.customer || "고객 미정"} ${task.related_system || "시스템 미정"} 업무는 담당자 간 원인 분석 및 고객 회신 지원이 필요합니다.`).join("\n")
      : "- 현재 입력 데이터 기준으로 별도 지원 요청 항목은 없습니다.",
    "",
    "[내부 공유 메모]",
    messengerMemoLines.length > 0
      ? messengerMemoLines.map((line) => `- ${line}`).join("\n")
      : "- 메신저 대화에서 별도 내부 공유 메모 후보를 찾지 못했습니다."
  ].join("\n");

  showToast("API Key 없이 로컬 샘플 보고서가 생성되었습니다.");
}

function buildTaskSection(tasks) {
  if (tasks.length === 0) {
    return "- 입력된 JIRA 업무 데이터가 없습니다.";
  }

  return tasks.map((task) => {
    const owner = task.owner || "담당자 미정";
    const progress = task.progress || "진척도 미정";
    const nextAction = task.next_action || "후속 조치 미정";
    return `- [${task.ticket_id || "티켓 없음"}] ${task.title || "제목 없음"} / ${owner} / ${task.status || "상태 미정"} / ${progress}\n  후속 조치: ${nextAction}`;
  }).join("\n");
}

function buildStatusSection(tasks) {
  const groups = groupTasksByStatus(tasks);
  const statuses = Object.keys(groups);

  if (statuses.length === 0) {
    return "- 상태별 업무 데이터가 없습니다.";
  }

  return statuses.map((status) => `- ${status}: ${groups[status].length}건`).join("\n");
}

function buildRiskSection(tasks) {
  const highPriorityTasks = tasks.filter((task) => String(task.priority).toLowerCase() === "high");
  const activeHighPriorityTasks = highPriorityTasks.filter((task) => task.status !== "완료");

  if (activeHighPriorityTasks.length === 0) {
    return "- 금일 기준 주요 위험 항목은 입력 데이터에서 확인되지 않았습니다.";
  }

  return activeHighPriorityTasks.map((task) => {
    return `- ${task.customer || "고객 미정"} / ${task.related_system || "시스템 미정"}: ${task.issue_summary || task.title || "이슈 요약 없음"}`;
  }).join("\n");
}

function buildReport() {
  const reportDate = reportDateInput.value || "작성일 미지정";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showToast("메신저 대화 내용 또는 JIRA 업무 데이터를 입력해 주세요.", "warning");
    return;
  }

  const tasks = parseJiraCsv(jiraText);
  const messengerSummary = summarizeMessenger(messengerText);
  const completedCount = tasks.filter((task) => task.status === "완료").length;
  const activeCount = Math.max(tasks.length - completedCount, 0);

  reportOutput.textContent = [
    `SecureX 기술지원팀 일일 업무보고서`,
    `작성일: ${reportDate}`,
    "",
    "1. 금일 업무 현황",
    `- 전체 JIRA 업무: ${tasks.length}건`,
    `- 완료 업무: ${completedCount}건`,
    `- 진행 또는 대기 업무: ${activeCount}건`,
    `- 메신저 주요 대화 라인: ${messengerSummary.lineCount}건`,
    "",
    "2. JIRA 업무 상세",
    buildTaskSection(tasks),
    "",
    "3. 상태별 요약",
    buildStatusSection(tasks),
    "",
    "4. 주요 이슈 및 위험 요소",
    buildRiskSection(tasks),
    "",
    "5. 메신저 대화 기반 참고 내용",
    messengerSummary.preview.length > 0
      ? messengerSummary.preview.map((line) => `- ${line}`).join("\n")
      : "- 입력된 메신저 대화 내용이 없습니다.",
    "",
    "6. 다음 조치",
    "- 진행 중인 High 우선순위 업무의 원인 분석과 고객 회신 일정을 우선 확인합니다.",
    "- 완료 업무는 고객 영향 여부와 모니터링 필요성을 재점검합니다.",
    "- 본 초안은 OpenAI API 연결 전 기본 화면 동작으로 생성된 보고서입니다."
  ].join("\n");

  showToast("보고서 초안이 생성되었습니다.");
}

function buildAiReportPrompt(reportDate, messengerText, jiraText) {
  return [
    "SecureX 기술지원팀의 일일 업무보고서를 한국어로 작성해 주세요.",
    "아래 7개 섹션 제목을 반드시 그대로 사용해 주세요.",
    "[일일 업무 요약]",
    "[주요 완료 업무]",
    "[진행 중 업무]",
    "[지연/이슈 사항]",
    "[내일 예정 업무]",
    "[지원 필요 사항]",
    "[내부 공유 메모]",
    "",
    "완료 업무, 진행 중 업무, 대기 또는 이슈 업무, 우선순위가 높은 업무, 내일 확인해야 할 업무를 반영해 주세요.",
    "고객명과 시스템명은 입력 데이터에 있는 범위에서만 사용하고, 없는 사실은 추측하지 마세요.",
    "",
    `작성일: ${reportDate}`,
    "",
    "[메신저 대화 내용]",
    messengerText || "입력된 메신저 대화 내용이 없습니다.",
    "",
    "[JIRA 업무 데이터]",
    jiraText || "입력된 JIRA 업무 데이터가 없습니다."
  ].join("\n");
}

function getOutputTextFromResponse(data) {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const outputItems = Array.isArray(data.output) ? data.output : [];
  return outputItems
    .flatMap((item) => Array.isArray(item.content) ? item.content : [])
    .map((content) => content.text || "")
    .filter(Boolean)
    .join("\n")
    .trim();
}

async function buildAiReport() {
  const apiKey = getSavedApiKey();
  if (!apiKey) {
    const message = "API Key가 설정되지 않았습니다. 먼저 API Key를 입력해 주세요.";
    reportOutput.textContent = message;
    showToast(message, "warning");
    return;
  }

  const reportDate = reportDateInput.value || "작성일 미지정";
  const messengerText = messengerInput.value.trim();
  const jiraText = jiraInput.value.trim();

  if (!messengerText && !jiraText) {
    showToast("AI 보고서를 만들려면 메신저 대화 또는 JIRA 업무 데이터를 입력해 주세요.", "warning");
    return;
  }

  reportOutput.textContent = "보고서 생성 방식: AI 보고서 생성\n\nOpenAI API로 보고서를 생성하는 중입니다.";
  aiReportButton.disabled = true;

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        input: [
          {
            role: "developer",
            content: [
              {
                type: "input_text",
                text: "당신은 보안회사 기술지원팀의 일일 업무보고서를 작성하는 업무 보조자입니다. 간결하고 사실 기반으로 작성하세요."
              }
            ]
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: buildAiReportPrompt(reportDate, messengerText, jiraText)
              }
            ]
          }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || "OpenAI API 요청에 실패했습니다.");
    }

    const aiReport = getOutputTextFromResponse(data);
    reportOutput.textContent = [
      "보고서 생성 방식: AI 보고서 생성",
      "",
      aiReport || "AI 보고서 응답 내용을 찾을 수 없습니다."
    ].join("\n");
    showToast("AI 보고서가 생성되었습니다.");
  } catch (error) {
    reportOutput.textContent = [
      "보고서 생성 방식: AI 보고서 생성",
      "",
      `AI 보고서 생성 중 오류가 발생했습니다: ${error.message}`
    ].join("\n");
    showToast("AI 보고서 생성에 실패했습니다.", "danger");
  } finally {
    aiReportButton.disabled = false;
  }
}

async function copyReport() {
  const text = reportOutput.textContent.trim();
  if (!text || text.startsWith("작성일,")) {
    showToast("복사할 보고서를 먼저 생성해 주세요.", "warning");
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast("보고서가 클립보드에 복사되었습니다.");
  } catch (error) {
    showToast("브라우저 보안 설정으로 복사에 실패했습니다.", "danger");
  }
}

function resetForm() {
  setToday();
  messengerInput.value = "";
  jiraInput.value = "";
  reportOutput.textContent = "작성일, 메신저 대화 내용, JIRA 업무 데이터를 입력한 뒤 보고서 생성 버튼을 누르세요.";
  showToast("입력값이 초기화되었습니다.");
}

loadSampleButton.addEventListener("click", loadSampleData);
localSampleButton.addEventListener("click", buildLocalSampleReport);
aiReportButton.addEventListener("click", buildAiReport);
saveApiKeyButton.addEventListener("click", saveApiKey);
deleteApiKeyButton.addEventListener("click", deleteApiKey);
copyButton.addEventListener("click", copyReport);
resetButton.addEventListener("click", resetForm);

setToday();
updateApiKeyStatus();
