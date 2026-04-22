const excelFile = document.getElementById("excelFile");
const terminalView = document.getElementById("terminalView");
const statusText = document.getElementById("statusText");
const dataTable = document.getElementById("dataTable");
const btnCopyImage = document.getElementById("btnCopyImage");

const state = {
  rows: [],
  index: 0,
  timer: null,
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

  const clientPort = int(pickField(row, ["clientPort", "client_port", "srcPort"], randInt(50000, 59999)));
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
      clientPort: randInt(50000, 59999),
      lostDatagrams: randInt(0, 3),
      totalDatagrams: randInt(16600, 17150),
    });
  });

  state.rows = rows;
  state.index = 0;
  renderCurrent();
}

async function parseExcel(file) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  state.rows = json.map(normalizeRow);
  state.index = 0;
  renderCurrent();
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

async function copyTerminalImage() {
  if (!state.rows.length) return;

  btnCopyImage.disabled = true;
  const oldLabel = btnCopyImage.textContent;
  btnCopyImage.textContent = "Đang copy...";

  const captureNode = document.createElement("pre");
  captureNode.className = "terminal terminal-capture";
  captureNode.style.position = "fixed";
  captureNode.style.left = "-10000px";
  captureNode.style.top = "0";
  captureNode.style.width = `${terminalView.clientWidth}px`;
  captureNode.style.maxHeight = "none";
  captureNode.style.height = "auto";
  captureNode.style.overflow = "hidden";
  captureNode.textContent = terminalView.textContent;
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
      a.download = `iperf-row-${state.index + 1}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }

    btnCopyImage.textContent = copied ? "Copied" : "Đã tải PNG";
    await sleep(1200);
  } catch (err) {
    console.error(err);
    btnCopyImage.textContent = "Copy lỗi";
    await sleep(1200);
  } finally {
    captureNode.remove();
    btnCopyImage.disabled = false;
    btnCopyImage.textContent = oldLabel;
  }
}

el("btnGenerate").addEventListener("click", randomRows);
el("btnSample").addEventListener("click", loadSample);
el("btnPrev").addEventListener("click", () => {
  if (!state.rows.length) return;
  stopPlay();
  state.index = (state.index - 1 + state.rows.length) % state.rows.length;
  renderCurrent();
});
el("btnNext").addEventListener("click", () => {
  if (!state.rows.length) return;
  stopPlay();
  state.index = (state.index + 1) % state.rows.length;
  renderCurrent();
});
el("btnPlay").addEventListener("click", playRows);
el("btnStop").addEventListener("click", stopPlay);
btnCopyImage.addEventListener("click", copyTerminalImage);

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

loadSample();
