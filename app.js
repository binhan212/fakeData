const excelFile = document.getElementById("excelFile");
const pingExcelFile = document.getElementById("pingExcelFile");
const bai2ExcelFile = document.getElementById("bai2ExcelFile");
const bai3ExcelFile = document.getElementById("bai3ExcelFile");
const terminalView = document.getElementById("terminalView");
const statusText = document.getElementById("statusText");
const dataTable = document.getElementById("dataTable");
const pingTerminalView = document.getElementById("pingTerminalView");
const pingStatusText = document.getElementById("pingStatusText");
const bai2TerminalView = document.getElementById("bai2TerminalView");
const bai2StatusText = document.getElementById("bai2StatusText");
const bai3TerminalView = document.getElementById("bai3TerminalView");
const bai3StatusText = document.getElementById("bai3StatusText");

const tabBtnIperf = document.getElementById("tabBtnIperf");
const tabBtnPing = document.getElementById("tabBtnPing");
const tabBtnBai2 = document.getElementById("tabBtnBai2");
const tabBtnBai3 = document.getElementById("tabBtnBai3");
const tabPanelIperf = document.getElementById("tabPanelIperf");
const tabPanelPing = document.getElementById("tabPanelPing");
const tabPanelBai2 = document.getElementById("tabPanelBai2");
const tabPanelBai3 = document.getElementById("tabPanelBai3");

const state = {
  rows: [],
  index: 0,
  pingRows: [],
  pingIndex: 0,
  bai2Rows: [],
  bai2Index: 0,
  bai3Rows: [],
  bai3Index: 0,
  timer: null,
  currentTab: "iperf",
};

const el = (id) => document.getElementById(id);

const fixed = (value, digits) => Number(value).toFixed(digits);
const int = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
};
const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const rand = (min, max) => {
  const lo = Number(min);
  const hi = Number(max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return 0;
  return Math.random() * (Math.max(lo, hi) - Math.min(lo, hi)) + Math.min(lo, hi);
};

const randInt = (min, max) => Math.round(rand(min, max));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function on(id, eventName, handler) {
  const node = el(id);
  if (!node) return;
  node.addEventListener(eventName, handler);
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

function pickField(row, aliases, fallback = undefined) {
  const keys = Object.keys(row || {});
  const normalized = {};
  keys.forEach((k) => {
    normalized[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = row[k];
  });
  for (const alias of aliases) {
    const key = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (key in normalized && normalized[key] !== "") {
      return normalized[key];
    }
  }
  return fallback;
}

function normalizeRow(row) {
  const durationSec = int(pickField(row, ["durationSec", "duration", "t"], 60), 60);
  const intervalSec = int(pickField(row, ["intervalSec", "interval", "i"], 10), 10);

  const targetIp = String(
    pickField(row, ["targetIp", "target_ip", "serverIp", "ip_server", "ipdich"], "10.88.0.5")
  );
  const localIp = String(
    pickField(row, ["localIp", "local_ip", "clientIp", "ip_local", "ipnoibo"], "192.168.4.251")
  );

  const transferPerIntervalMB = num(
    pickField(row, ["transferPerIntervalMB", "transfer", "transfer_mb", "intervalTransfer"], 3.93),
    3.93
  );

  const bandwidthMbps = num(
    pickField(row, ["bandwidthMbps", "bandwidth", "bw", "mbps"], 3.3),
    3.3
  );

  const totalTransferMB = num(
    pickField(row, ["totalTransferMB", "totalTransfer", "transferTotal", "total_mb"], transferPerIntervalMB * (durationSec / intervalSec)),
    transferPerIntervalMB * (durationSec / intervalSec)
  );

  const jitterMs = num(pickField(row, ["jitterMs", "jitter", "jitter_ms"], 0.299), 0.299);

  const clientPort = int(pickField(row, ["clientPort", "client_port", "srcPort"], 52950));
  const lostDatagrams = int(pickField(row, ["lostDatagrams", "lost", "lostPackets"], 0));
  const totalDatagrams = int(pickField(row, ["totalDatagrams", "totalPackets", "datagrams"], 16892));

  return {
    targetIp,
    localIp,
    durationSec,
    intervalSec,
    transferPerIntervalMB,
    bandwidthMbps,
    totalTransferMB,
    jitterMs,
    clientPort,
    lostDatagrams,
    totalDatagrams,
  };
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function rowToTerminal(row) {
  const loops = Math.max(1, Math.floor(row.durationSec / row.intervalSec));
  const lines = [];

  lines.push(`C:\\iperf3>iperf3 -c ${row.targetIp} -u -b ${fixed(row.bandwidthMbps, 1)}M -t ${row.durationSec} -i ${row.intervalSec}`);
  lines.push(`Connecting to host ${row.targetIp}, port 5201`);
  lines.push(`[  4] local ${row.localIp} port ${row.clientPort} connected to ${row.targetIp} port 5201`);
  lines.push(`[ ID] Interval           Transfer      Bandwidth      Total Datagrams`);

  for (let i = 0; i < loops; i += 1) {
    const start = fixed(i * row.intervalSec, 2).padStart(5, " ");
    const end = fixed((i + 1) * row.intervalSec, 2).padStart(5, " ");
    const delta = rand(-0.01, 0.01);
    const transfer = Math.max(0, row.transferPerIntervalMB + delta);
    const grams = Math.max(1, Math.round((row.totalDatagrams / loops) + rand(-2, 2)));
    lines.push(`[  4] ${start}-${end} sec   ${fixed(transfer, 2).padStart(5, " ")} MBytes   ${fixed(row.bandwidthMbps, 2).padStart(5, " ")} Mbits/sec   ${String(grams).padStart(5, " ")}`);
  }

  lines.push("- - - - - - - - - - - - - - - - - - - - - -");
  lines.push(`[ ID] Interval           Transfer      Bandwidth      Jitter      Lost/Total Datagrams`);
  lines.push(`[  4]   0.00-${fixed(row.durationSec, 2)} sec   ${fixed(row.totalTransferMB, 1).padStart(5, " ")} MBytes   ${fixed(row.bandwidthMbps, 2).padStart(5, " ")} Mbits/sec   ${fixed(row.jitterMs, 3).padStart(5, " ")} ms   ${row.lostDatagrams}/${row.totalDatagrams} (${fixed((row.lostDatagrams / Math.max(row.totalDatagrams, 1)) * 100, 0)}%)`);
  lines.push("");
  lines.push(`Sent ${row.totalDatagrams} datagrams`);
  lines.push("iperf Done.");

  let text = lines.join("\n");
  const marks = [
    row.targetIp,
    row.localIp,
    `${fixed(row.transferPerIntervalMB, 2)} MBytes`,
    `${fixed(row.totalTransferMB, 1)} MBytes`,
    `${fixed(row.jitterMs, 3)} ms`,
  ];

  marks.forEach((m) => {
    text = text.replace(m, `<span class=\"hl\">${m}</span>`);
  });

  return text;
}

function renderTable() {
  const rows = state.rows;
  const thead = dataTable.querySelector("thead");
  const tbody = dataTable.querySelector("tbody");

  if (!rows.length) {
    thead.innerHTML = "";
    tbody.innerHTML = "";
    return;
  }

  const headers = ["#", "targetIp", "localIp", "transferPerIntervalMB", "bandwidthMbps", "totalTransferMB", "jitterMs"];
  thead.innerHTML = `<tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>`;

  tbody.innerHTML = rows
    .map((r, i) => {
      const active = i === state.index ? "active-row" : "";
      return `<tr class="${active}">
        <td>${i + 1}</td>
        <td>${escapeHtml(r.targetIp)}</td>
        <td>${escapeHtml(r.localIp)}</td>
        <td>${fixed(r.transferPerIntervalMB, 2)}</td>
        <td>${fixed(r.bandwidthMbps, 2)}</td>
        <td>${fixed(r.totalTransferMB, 1)}</td>
        <td>${fixed(r.jitterMs, 3)}</td>
      </tr>`;
    })
    .join("");
}

function renderCurrent() {
  if (!state.rows.length) {
    terminalView.textContent = "Đang chờ dữ liệu...";
    statusText.textContent = "Chưa có dữ liệu.";
    renderTable();
    return;
  }

  const row = state.rows[state.index];
  terminalView.innerHTML = rowToTerminal(row);
  statusText.textContent = `Row ${state.index + 1}/${state.rows.length} | Target: ${row.targetIp} | Local: ${row.localIp}`;
  renderTable();
}

function stopPlay() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

function playRows() {
  if (!state.rows.length) return;
  stopPlay();
  const delay = Math.max(200, int(el("playDelay").value, 1200));
  state.timer = setInterval(() => {
    state.index = (state.index + 1) % state.rows.length;
    renderCurrent();
  }, delay);
}

function randomRows() {
  const rowsCount = Math.max(1, int(el("rowsCount").value, 8));

  const targetBase = el("targetBase").value || "10.88.0.";
  const localBase = el("localBase").value || "192.168.4.";

  const targetStart = int(el("targetStart").value, 5);
  const targetEnd = int(el("targetEnd").value, 25);
  const localStart = int(el("localStart").value, 50);
  const localEnd = int(el("localEnd").value, 210);

  const transferMin = num(el("transferMin").value, 3.88);
  const transferMax = num(el("transferMax").value, 3.96);
  const bwMin = num(el("bwMin").value, 3.2);
  const bwMax = num(el("bwMax").value, 3.6);
  const jitterMin = num(el("jitterMin").value, 0.12);
  const jitterMax = num(el("jitterMax").value, 0.4);

  const durationSec = 60;
  const intervalSec = 10;

  const rows = Array.from({ length: rowsCount }, () => {
    const transfer = rand(transferMin, transferMax);
    const bw = rand(bwMin, bwMax);
    const jitter = rand(jitterMin, jitterMax);

    return normalizeRow({
      targetIp: `${targetBase}${randInt(targetStart, targetEnd)}`,
      localIp: `${localBase}${randInt(localStart, localEnd)}`,
      transferPerIntervalMB: transfer,
      bandwidthMbps: bw,
      totalTransferMB: transfer * (durationSec / intervalSec),
      jitterMs: jitter,
      durationSec,
      intervalSec,
      clientPort: 52950,
      lostDatagrams: randInt(0, 3),
      totalDatagrams: randInt(16600, 17150),
    });
  });

  state.rows = rows;
  state.index = 0;
  renderCurrent();
}

async function parseExcel(file) {
  const rows = await readWorkbookRows(file);
  state.rows = rows.map(normalizeRow);
  state.index = 0;
  renderCurrent();
}

async function readWorkbookRows(file) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: "" });
}

function loadSample() {
  state.rows = [
    normalizeRow({ targetIp: "10.88.0.5", localIp: "192.168.4.251", transferPerIntervalMB: 3.93, bandwidthMbps: 3.3, totalTransferMB: 23.6, jitterMs: 0.299 }),
    normalizeRow({ targetIp: "10.88.0.9", localIp: "192.168.4.180", transferPerIntervalMB: 3.95, bandwidthMbps: 3.42, totalTransferMB: 23.7, jitterMs: 0.240 }),
    normalizeRow({ targetIp: "10.88.0.14", localIp: "192.168.4.205", transferPerIntervalMB: 3.90, bandwidthMbps: 3.28, totalTransferMB: 23.4, jitterMs: 0.332 }),
  ];
  state.index = 0;
  renderCurrent();
}

function setActiveTab(tabName) {
  const active = ["iperf", "ping", "bai2", "bai3"].includes(tabName) ? tabName : "iperf";
  const isIperf = active === "iperf";
  const isPing = active === "ping";
  const isBai2 = active === "bai2";
  const isBai3 = active === "bai3";

  state.currentTab = active;

  if (tabBtnIperf) {
    tabBtnIperf.classList.toggle("active", isIperf);
    tabBtnIperf.setAttribute("aria-selected", String(isIperf));
  }
  if (tabBtnPing) {
    tabBtnPing.classList.toggle("active", isPing);
    tabBtnPing.setAttribute("aria-selected", String(isPing));
  }
  if (tabBtnBai2) {
    tabBtnBai2.classList.toggle("active", isBai2);
    tabBtnBai2.setAttribute("aria-selected", String(isBai2));
  }
  if (tabBtnBai3) {
    tabBtnBai3.classList.toggle("active", isBai3);
    tabBtnBai3.setAttribute("aria-selected", String(isBai3));
  }

  if (tabPanelIperf) {
    tabPanelIperf.classList.toggle("hidden", !isIperf);
  }
  if (tabPanelPing) {
    tabPanelPing.classList.toggle("hidden", !isPing);
  }
  if (tabPanelBai2) {
    tabPanelBai2.classList.toggle("hidden", !isBai2);
  }
  if (tabPanelBai3) {
    tabPanelBai3.classList.toggle("hidden", !isBai3);
  }

  if (!isIperf) {
    stopPlay();
  }
}

function createPingRecord(config) {
  const {
    replyIp,
    packets,
    bytes,
    ttl,
    realMin,
    realMax,
    statsMin,
    statsMax,
    statsAverage,
  } = config;

  const lines = [];

  for (let i = 0; i < packets; i += 1) {
    const t = randInt(realMin, realMax);
    lines.push(`Reply from ${replyIp}: bytes=${bytes} time=${t}ms TTL=${ttl}`);
  }

  lines.push("");
  lines.push(`Ping statistics for ${replyIp}:`);
  lines.push(`    Packets: Sent = ${packets}, Received = ${packets}, Lost = 0 (0% loss),`);
  lines.push("Approximate round trip times in milli-seconds:");
  lines.push(`    Minimum = ${statsMin}ms, Maximum = ${statsMax}ms, Average = ${statsAverage}ms`);

  let html = escapeHtml(lines.join("\n"));
  html = html.replaceAll(replyIp, `<span class=\"hl-hot\">${replyIp}</span>`);
  html = html.replace(
    `Minimum = ${statsMin}ms, Maximum = ${statsMax}ms, Average = ${statsAverage}ms`,
    `Minimum = ${statsMin}ms, Maximum = <span class=\"hl-hot\">${statsMax}ms</span>, Average = <span class=\"hl-hot\">${statsAverage}ms</span>`
  );

  return {
    html,
    replyIp,
    packets,
    realMin,
    realMax,
  };
}

function renderPingCurrent() {
  if (!state.pingRows.length) {
    pingTerminalView.textContent = "Đang chờ dữ liệu...";
    pingStatusText.textContent = "Chưa có dữ liệu ping.";
    return;
  }

  const row = state.pingRows[state.pingIndex];
  pingTerminalView.innerHTML = row.html;
  pingStatusText.textContent = `Row ${state.pingIndex + 1}/${state.pingRows.length} | IP: ${row.replyIp} | Packets: ${row.packets} | Time range: ${row.realMin}-${row.realMax}ms`;
}

function renderPingOutput() {
  const replyIp = (el("pingReplyIp").value || "10.119.249.213").trim();
  const rowsCount = Math.max(1, int(el("pingRowsCount").value, 8));
  const packets = Math.max(1, int(el("pingPackets").value, 1000));
  const bytes = Math.max(1, int(el("pingBytes").value, 1500));
  const ttl = Math.max(1, Math.min(255, int(el("pingTtl").value, 126)));

  const timeMin = Math.max(0, int(el("pingTimeMin").value, 1));
  const timeMax = Math.max(0, int(el("pingTimeMax").value, 2));
  const realMin = Math.min(timeMin, timeMax);
  const realMax = Math.max(timeMin, timeMax);

  const statsMin = realMin;
  const statsMax = Math.max(0, int(el("pingSummaryMax").value, 2));
  const statsAverage = Math.max(0, int(el("pingSummaryAverage").value, 1));

  state.pingRows = Array.from({ length: rowsCount }, () =>
    createPingRecord({
      replyIp,
      packets,
      bytes,
      ttl,
      realMin,
      realMax,
      statsMin,
      statsMax,
      statsAverage,
    })
  );
  state.pingIndex = 0;
  renderPingCurrent();
}

function normalizePingImportRow(row) {
  const replyIp = String(pickField(row, ["replyIp", "targetIp", "ip", "ipreply"], "10.88.0.5"));
  const packets = Math.max(1, int(pickField(row, ["packets", "packet", "count"], 10)));
  const bytes = Math.max(1, int(pickField(row, ["bytes", "size"], 1500)));
  const ttl = Math.max(1, Math.min(255, int(pickField(row, ["ttl"], 126))));
  const timeMinRaw = Math.max(0, int(pickField(row, ["timeMin", "minTime"], 1)));
  const timeMaxRaw = Math.max(0, int(pickField(row, ["timeMax", "maxTime"], 2)));
  const timeMin = Math.min(timeMinRaw, timeMaxRaw);
  const timeMax = Math.max(timeMinRaw, timeMaxRaw);
  const summaryMax = Math.max(0, int(pickField(row, ["summaryMax", "maxSummary", "maximum"], 2)));
  const summaryAverage = Math.max(0, int(pickField(row, ["summaryAverage", "avg", "average"], 1)));

  return {
    replyIp,
    packets,
    bytes,
    ttl,
    realMin: timeMin,
    realMax: timeMax,
    statsMin: timeMin,
    statsMax: summaryMax,
    statsAverage: summaryAverage,
  };
}

async function parsePingExcel(file) {
  const rows = await readWorkbookRows(file);
  state.pingRows = rows.map((row) => createPingRecord(normalizePingImportRow(row)));
  state.pingIndex = 0;
  renderPingCurrent();
}

function createBai2Record(config) {
  const {
    targetIp,
    localIp,
    durationSec,
    intervalSec,
    transferMin,
    transferMax,
    bwMin,
    bwMax,
    senderTransfer,
    senderBw,
    receiverTransfer,
    receiverBw,
  } = config;

  const loops = Math.max(1, Math.floor(durationSec / Math.max(intervalSec, 1)));
  const localPort = 50664;
  const lines = [];

  lines.push(`C:\\iperf3>iperf3 -c ${targetIp}`);
  lines.push(`Connecting to host ${targetIp}, port 5201`);
  lines.push(`[  4] local ${localIp} port ${localPort} connected to ${targetIp} port 5201`);
  lines.push(`[ ID] Interval           Transfer       Bandwidth`);

  for (let i = 0; i < loops; i += 1) {
    const start = fixed(i * intervalSec, 2).padStart(5, " ");
    const end = fixed((i + 1) * intervalSec, 2).padStart(5, " ");
    const transfer = fixed(rand(transferMin, transferMax), 1).padStart(4, " ");
    const bw = fixed(rand(bwMin, bwMax), 0).padStart(4, " ");
    lines.push(`[  4] ${start}-${end} sec   ${transfer} MBytes   ${bw} Mbits/sec`);
  }

  lines.push("------------------------------");
  lines.push(`[ ID] Interval           Transfer       Bandwidth`);
  lines.push(`[  4]   0.00-${fixed(durationSec, 2)} sec   ${fixed(senderTransfer, 3)} MBytes   ${fixed(senderBw, 3)} Mbits/sec    sender`);
  lines.push(`[  4]   0.00-${fixed(durationSec, 2)} sec   ${fixed(receiverTransfer, 3)} MBytes   ${fixed(receiverBw, 3)} Mbits/sec    receiver`);
  lines.push("");
  lines.push("iperf Done.");
  lines.push("");
  lines.push("C:\\iperf3>");

  let html = escapeHtml(lines.join("\n"));
  html = html.replace(localIp, `<span class=\"hl-hot\">${localIp}</span>`);
  html = html.replace(
    `${fixed(senderTransfer, 3)} MBytes   ${fixed(senderBw, 3)} Mbits/sec    sender`,
    `<span class=\"hl-hot\">${fixed(senderTransfer, 3)} MBytes   ${fixed(senderBw, 3)} Mbits/sec</span>    sender`
  );
  html = html.replace(
    `${fixed(receiverTransfer, 3)} MBytes   ${fixed(receiverBw, 3)} Mbits/sec    receiver`,
    `<span class=\"hl-hot\">${fixed(receiverTransfer, 3)} MBytes   ${fixed(receiverBw, 3)} Mbits/sec</span>    receiver`
  );

  return {
    html,
    targetIp,
    localIp,
    durationSec,
    intervalSec,
  };
}

function renderBai2Current() {
  if (!state.bai2Rows.length) {
    bai2TerminalView.textContent = "Đang chờ dữ liệu...";
    bai2StatusText.textContent = "Chưa có dữ liệu Bài 2.";
    return;
  }

  const row = state.bai2Rows[state.bai2Index];
  bai2TerminalView.innerHTML = row.html;
  bai2StatusText.textContent = `Row ${state.bai2Index + 1}/${state.bai2Rows.length} | Target: ${row.targetIp} | Local: ${row.localIp} | ${row.intervalSec}s/${row.durationSec}s`;
}

function renderBai2Output() {
  const rowsCount = Math.max(1, int(el("bai2RowsCount").value, 8));
  const targetIp = (el("bai2TargetIp").value || "10.88.0.5").trim();
  const localIp = (el("bai2LocalIp").value || "192.168.4.251").trim();
  const durationSec = Math.max(1, int(el("bai2DurationSec").value, 10));
  const intervalSec = Math.max(1, int(el("bai2IntervalSec").value, 1));

  const transferMin = num(el("bai2TransferMin").value, 36.8);
  const transferMax = num(el("bai2TransferMax").value, 37.6);
  const bwMin = num(el("bai2BwMin").value, 307);
  const bwMax = num(el("bai2BwMax").value, 315);

  const senderTransfer = num(el("bai2SenderTransfer").value, 373);
  const senderBw = num(el("bai2SenderBw").value, 313);
  const receiverTransfer = num(el("bai2ReceiverTransfer").value, 373);
  const receiverBw = num(el("bai2ReceiverBw").value, 313);

  state.bai2Rows = Array.from({ length: rowsCount }, () =>
    createBai2Record({
      targetIp,
      localIp,
      durationSec,
      intervalSec,
      transferMin,
      transferMax,
      bwMin,
      bwMax,
      senderTransfer,
      senderBw,
      receiverTransfer,
      receiverBw,
    })
  );
  state.bai2Index = 0;
  renderBai2Current();
}

function normalizeBai2ImportRow(row) {
  return {
    targetIp: String(pickField(row, ["targetIp", "serverIp", "ip"], "10.88.0.5")),
    localIp: String(pickField(row, ["localIp", "clientIp", "local"], "192.168.4.251")),
    durationSec: Math.max(1, int(pickField(row, ["durationSec", "duration"], 10))),
    intervalSec: Math.max(1, int(pickField(row, ["intervalSec", "interval"], 1))),
    transferMin: num(pickField(row, ["transferMin", "transfer_min"], 36.8)),
    transferMax: num(pickField(row, ["transferMax", "transfer_max"], 37.6)),
    bwMin: num(pickField(row, ["bwMin", "bandwidthMin"], 307)),
    bwMax: num(pickField(row, ["bwMax", "bandwidthMax"], 315)),
    senderTransfer: num(pickField(row, ["senderTransfer", "summarySenderTransfer"], 373)),
    senderBw: num(pickField(row, ["senderBw", "summarySenderBw"], 313)),
    receiverTransfer: num(pickField(row, ["receiverTransfer", "summaryReceiverTransfer"], 373)),
    receiverBw: num(pickField(row, ["receiverBw", "summaryReceiverBw"], 313)),
  };
}

async function parseBai2Excel(file) {
  const rows = await readWorkbookRows(file);
  state.bai2Rows = rows.map((row) => createBai2Record(normalizeBai2ImportRow(row)));
  state.bai2Index = 0;
  renderBai2Current();
}

function createBai3Record(config) {
  const {
    targetIp,
    localIp,
    durationSec,
    intervalSec,
    transferMin,
    transferMax,
    bwMin,
    bwMax,
    dgMin,
    dgMax,
    summaryTransfer,
    summaryBw,
    summaryJitter,
    lostDatagrams,
    sentDatagrams,
  } = config;

  const loops = Math.max(1, Math.floor(durationSec / Math.max(intervalSec, 1)));
  const localPort = 52950;
  const lines = [];

  lines.push(`C:\\iperf3>iperf3 -c ${targetIp} -u -t ${durationSec} -i ${intervalSec} -f mbits`);
  lines.push(`Connecting to host ${targetIp}, port 5201`);
  lines.push(`[  4] local ${localIp} port ${localPort} connected to ${targetIp} port 5201`);
  lines.push(`[ ID] Interval           Transfer      Bandwidth      Total Datagrams`);

  for (let i = 0; i < loops; i += 1) {
    const start = fixed(i * intervalSec + (i === 0 ? 0 : 0.01), 2).padStart(5, " ");
    const end = fixed((i + 1) * intervalSec + 0.01, 2).padStart(5, " ");
    const transfer = fixed(rand(transferMin, transferMax), 2).padStart(5, " ");
    const bw = fixed(rand(bwMin, bwMax), 2).padStart(5, " ");
    const dg = String(randInt(dgMin, dgMax)).padStart(3, " ");
    lines.push(`[  4] ${start}-${end} sec   ${transfer} MBytes   ${bw} Mbits/sec   ${dg}`);
  }

  const lostPct = fixed((Math.max(0, lostDatagrams) / Math.max(1, sentDatagrams)) * 100, 0);

  lines.push("------------------------------");
  lines.push(`[ ID] Interval           Transfer      Bandwidth      Jitter      Lost/Total Datagrams`);
  lines.push(`[  4]   0.00-${fixed(durationSec + 0.01, 2)} sec   ${fixed(summaryTransfer, 2)} MBytes   ${fixed(summaryBw, 2)} Mbits/sec   ${fixed(summaryJitter, 3)} ms   ${Math.max(0, lostDatagrams)}/${Math.max(1, sentDatagrams)} (${lostPct}%)`);
  lines.push(`[  4] Sent ${Math.max(1, sentDatagrams)} datagrams`);
  lines.push("");
  lines.push("iperf Done.");

  let html = escapeHtml(lines.join("\n"));
  html = html.replace(localIp, `<span class=\"hl-hot\">${localIp}</span>`);
  html = html.replace(
    `${fixed(summaryTransfer, 2)} MBytes   ${fixed(summaryBw, 2)} Mbits/sec   ${fixed(summaryJitter, 3)} ms`,
    `<span class=\"hl-hot\">${fixed(summaryTransfer, 2)} MBytes   ${fixed(summaryBw, 2)} Mbits/sec   ${fixed(summaryJitter, 3)} ms</span>`
  );

  return {
    html,
    targetIp,
    localIp,
    durationSec,
    intervalSec,
  };
}

function renderBai3Current() {
  if (!state.bai3Rows.length) {
    bai3TerminalView.textContent = "Đang chờ dữ liệu...";
    bai3StatusText.textContent = "Chưa có dữ liệu Bài 3.";
    return;
  }

  const row = state.bai3Rows[state.bai3Index];
  bai3TerminalView.innerHTML = row.html;
  bai3StatusText.textContent = `Row ${state.bai3Index + 1}/${state.bai3Rows.length} | Target: ${row.targetIp} | Local: ${row.localIp} | ${row.intervalSec}s/${row.durationSec}s`;
}

function renderBai3Output() {
  const rowsCount = Math.max(1, int(el("bai3RowsCount").value, 8));
  const targetIp = (el("bai3TargetIp").value || "10.88.0.5").trim();
  const localIp = (el("bai3LocalIp").value || "192.168.4.251").trim();
  const durationSec = Math.max(1, int(el("bai3DurationSec").value, 60));
  const intervalSec = Math.max(1, int(el("bai3IntervalSec").value, 10));

  const transferMin = num(el("bai3TransferMin").value, 1.23);
  const transferMax = num(el("bai3TransferMax").value, 1.26);
  const bwMin = num(el("bai3BwMin").value, 1.04);
  const bwMax = num(el("bai3BwMax").value, 1.06);
  const dgMin = Math.max(1, int(el("bai3DgMin").value, 158));
  const dgMax = Math.max(1, int(el("bai3DgMax").value, 162));

  const summaryTransferMin = num(el("bai3SummaryTransferMin").value, 7.40);
  const summaryTransferMax = num(el("bai3SummaryTransferMax").value, 7.60);
  const summaryBwMin = num(el("bai3SummaryBwMin").value, 1.03);
  const summaryBwMax = num(el("bai3SummaryBwMax").value, 1.07);
  const summaryJitterMin = num(el("bai3SummaryJitterMin").value, 0.350);
  const summaryJitterMax = num(el("bai3SummaryJitterMax").value, 0.450);
  const lostDatagrams = Math.max(0, int(el("bai3LostDatagrams").value, 0));
  const sentDatagrams = Math.max(1, int(el("bai3SentDatagrams").value, 959));

  state.bai3Rows = Array.from({ length: rowsCount }, () =>
    createBai3Record({
      targetIp,
      localIp,
      durationSec,
      intervalSec,
      transferMin,
      transferMax,
      bwMin,
      bwMax,
      dgMin,
      dgMax,
      summaryTransfer: rand(summaryTransferMin, summaryTransferMax),
      summaryBw: rand(summaryBwMin, summaryBwMax),
      summaryJitter: rand(summaryJitterMin, summaryJitterMax),
      lostDatagrams,
      sentDatagrams,
    })
  );
  state.bai3Index = 0;
  renderBai3Current();
}

function normalizeBai3ImportRow(row) {
  return {
    targetIp: String(pickField(row, ["targetIp", "serverIp", "ip"], "10.88.0.5")),
    localIp: String(pickField(row, ["localIp", "clientIp", "local"], "192.168.4.251")),
    durationSec: Math.max(1, int(pickField(row, ["durationSec", "duration"], 60))),
    intervalSec: Math.max(1, int(pickField(row, ["intervalSec", "interval"], 10))),
    transferMin: num(pickField(row, ["transferMin", "transfer_min"], 1.23)),
    transferMax: num(pickField(row, ["transferMax", "transfer_max"], 1.26)),
    bwMin: num(pickField(row, ["bwMin", "bandwidthMin"], 1.04)),
    bwMax: num(pickField(row, ["bwMax", "bandwidthMax"], 1.06)),
    dgMin: Math.max(1, int(pickField(row, ["dgMin", "datagramsMin"], 158))),
    dgMax: Math.max(1, int(pickField(row, ["dgMax", "datagramsMax"], 162))),
    summaryTransfer: num(pickField(row, ["summaryTransfer", "transferSummary"], rand(7.40, 7.60))),
    summaryBw: num(pickField(row, ["summaryBw", "bandwidthSummary"], rand(1.03, 1.07))),
    summaryJitter: num(pickField(row, ["summaryJitter", "jitter"], rand(0.350, 0.450))),
    lostDatagrams: Math.max(0, int(pickField(row, ["lostDatagrams", "lost"], 0))),
    sentDatagrams: Math.max(1, int(pickField(row, ["sentDatagrams", "sent"], 959))),
  };
}

async function parseBai3Excel(file) {
  const rows = await readWorkbookRows(file);
  state.bai3Rows = rows.map((row) => createBai3Record(normalizeBai3ImportRow(row)));
  state.bai3Index = 0;
  renderBai3Current();
}

async function copyTerminalImage(buttonEl) {
  if (!buttonEl) return;

  const targetId = buttonEl.dataset.copyTarget;
  const targetNode = targetId ? document.getElementById(targetId) : null;
  if (!targetNode) return;

  const plainText = (targetNode.innerText || targetNode.textContent || "").trim();
  if (!plainText) return;

  buttonEl.disabled = true;
  const oldLabel = buttonEl.textContent;
  buttonEl.textContent = "Đang copy...";

  const width = Math.max(320, Math.round(targetNode.getBoundingClientRect().width || targetNode.clientWidth || 640));

  const captureNode = document.createElement("pre");
  captureNode.className = "terminal terminal-capture";
  captureNode.style.position = "fixed";
  captureNode.style.left = "-10000px";
  captureNode.style.top = "0";
  captureNode.style.width = `${width}px`;
  captureNode.style.maxHeight = "none";
  captureNode.style.height = "auto";
  captureNode.style.overflow = "hidden";
  captureNode.textContent = plainText;
  document.body.appendChild(captureNode);

  try {
    const canvas = await html2canvas(captureNode, {
      backgroundColor: "#050b12",
      scale: Math.min(3, window.devicePixelRatio || 2),
    });
    const blob = await canvasToBlob(canvas);

    let copied = false;
    if (blob && navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            "image/png": blob,
          }),
        ]);
        copied = true;
      } catch (err) {
        copied = false;
      }
    }

    if (!copied && blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const filePrefix = buttonEl.dataset.copyName || "terminal";
      a.download = `${filePrefix}-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }

    buttonEl.textContent = copied ? "Copied" : "Đã tải PNG";
    await sleep(1200);
  } catch (err) {
    console.error(err);
    buttonEl.textContent = "Copy lỗi";
    await sleep(1200);
  } finally {
    captureNode.remove();
    buttonEl.disabled = false;
    buttonEl.textContent = oldLabel;
  }
}

on("btnGenerate", "click", randomRows);
on("btnSample", "click", loadSample);
on("btnGeneratePing", "click", renderPingOutput);
on("btnGenerateBai2", "click", renderBai2Output);
on("btnGenerateBai3", "click", renderBai3Output);
on("btnPingPrev", "click", () => {
  if (!state.pingRows.length) return;
  state.pingIndex = (state.pingIndex - 1 + state.pingRows.length) % state.pingRows.length;
  renderPingCurrent();
});
on("btnPingNext", "click", () => {
  if (!state.pingRows.length) return;
  state.pingIndex = (state.pingIndex + 1) % state.pingRows.length;
  renderPingCurrent();
});
on("btnBai2Prev", "click", () => {
  if (!state.bai2Rows.length) return;
  state.bai2Index = (state.bai2Index - 1 + state.bai2Rows.length) % state.bai2Rows.length;
  renderBai2Current();
});
on("btnBai2Next", "click", () => {
  if (!state.bai2Rows.length) return;
  state.bai2Index = (state.bai2Index + 1) % state.bai2Rows.length;
  renderBai2Current();
});
on("btnBai3Prev", "click", () => {
  if (!state.bai3Rows.length) return;
  state.bai3Index = (state.bai3Index - 1 + state.bai3Rows.length) % state.bai3Rows.length;
  renderBai3Current();
});
on("btnBai3Next", "click", () => {
  if (!state.bai3Rows.length) return;
  state.bai3Index = (state.bai3Index + 1) % state.bai3Rows.length;
  renderBai3Current();
});
on("btnPrev", "click", () => {
  if (!state.rows.length) return;
  stopPlay();
  state.index = (state.index - 1 + state.rows.length) % state.rows.length;
  renderCurrent();
});
on("btnNext", "click", () => {
  if (!state.rows.length) return;
  stopPlay();
  state.index = (state.index + 1) % state.rows.length;
  renderCurrent();
});
on("btnPlay", "click", playRows);
on("btnStop", "click", stopPlay);
document.querySelectorAll(".js-copy-image").forEach((buttonEl) => {
  buttonEl.addEventListener("click", () => copyTerminalImage(buttonEl));
});

if (tabBtnIperf) {
  tabBtnIperf.addEventListener("click", () => setActiveTab("iperf"));
}

if (tabBtnPing) {
  tabBtnPing.addEventListener("click", () => setActiveTab("ping"));
}

if (tabBtnBai2) {
  tabBtnBai2.addEventListener("click", () => setActiveTab("bai2"));
}

if (tabBtnBai3) {
  tabBtnBai3.addEventListener("click", () => setActiveTab("bai3"));
}

if (excelFile) {
  excelFile.addEventListener("change", async (e) => {
    stopPlay();
    const [file] = e.target.files || [];
    if (!file) return;
    try {
      await parseExcel(file);
    } catch (err) {
      console.error(err);
      alert("Không đọc được file Excel. Vui lòng kiểm tra định dạng/cột dữ liệu.");
    }
  });
}

if (pingExcelFile) {
  pingExcelFile.addEventListener("change", async (e) => {
    const [file] = e.target.files || [];
    if (!file) return;
    try {
      await parsePingExcel(file);
    } catch (err) {
      console.error(err);
      alert("Không đọc được file cho Bài 1. Vui lòng kiểm tra định dạng/cột dữ liệu.");
    }
  });
}

if (bai2ExcelFile) {
  bai2ExcelFile.addEventListener("change", async (e) => {
    const [file] = e.target.files || [];
    if (!file) return;
    try {
      await parseBai2Excel(file);
    } catch (err) {
      console.error(err);
      alert("Không đọc được file cho Bài 2. Vui lòng kiểm tra định dạng/cột dữ liệu.");
    }
  });
}

if (bai3ExcelFile) {
  bai3ExcelFile.addEventListener("change", async (e) => {
    const [file] = e.target.files || [];
    if (!file) return;
    try {
      await parseBai3Excel(file);
    } catch (err) {
      console.error(err);
      alert("Không đọc được file cho Bài 3. Vui lòng kiểm tra định dạng/cột dữ liệu.");
    }
  });
}

loadSample();
renderPingOutput();
renderBai2Output();
renderBai3Output();
setActiveTab("iperf");
