const STORAGE_PREFIX = "expense_app_";
let currentUser = null;

window.addEventListener("DOMContentLoaded", () => {
  updateNetworkStatus();
  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);

  const savedSession = localStorage.getItem(STORAGE_PREFIX + "session");
  if (savedSession) {
    currentUser = savedSession;
    showAppView();
  }
});

function updateNetworkStatus() {
  const statusEl = document.getElementById("network-status");
  if (navigator.onLine) {
    statusEl.textContent = "狀態：已連線（離線快取已同步）";
    statusEl.style.color = "#059669";
  } else {
    statusEl.textContent = "狀態：離線模式（本機記賬正常運作）";
    statusEl.style.color = "#d97706";
  }
}

async function hashPassword(password) {
  const msgBuffer = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

async function handleRegister() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const msgEl = document.getElementById("auth-msg");

  if (!username || !password) {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = "請輸入使用者名稱與密碼。";
    return;
  }

  const userKey = STORAGE_PREFIX + "user_" + username;
  if (localStorage.getItem(userKey)) {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = "此名稱已被註冊，請直接登入或更換名稱。";
    return;
  }

  const hashedPassword = await hashPassword(password);
  const initialData = {
    password: hashedPassword,
    transactions: []
  };

  localStorage.setItem(userKey, JSON.stringify(initialData));
  msgEl.style.color = "#059669";
  msgEl.textContent = "註冊成功！正在進入賬本...";

  setTimeout(() => {
    currentUser = username;
    localStorage.setItem(STORAGE_PREFIX + "session", currentUser);
    showAppView();
  }, 500);
}

async function handleLogin() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const msgEl = document.getElementById("auth-msg");

  const userKey = STORAGE_PREFIX + "user_" + username;
  const rawData = localStorage.getItem(userKey);

  if (!rawData) {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = "找不到此賬本，請先點擊註冊。";
    return;
  }

  const userData = JSON.parse(rawData);
  const hashedPassword = await hashPassword(password);

  if (userData.password === hashedPassword) {
    currentUser = username;
    localStorage.setItem(STORAGE_PREFIX + "session", currentUser);
    msgEl.textContent = "";
    showAppView();
  } else {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = "密碼錯誤，請再試一次。";
  }
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem(STORAGE_PREFIX + "session");
  document.getElementById("app-view").classList.add("hidden");
  document.getElementById("auth-view").classList.remove("hidden");
  document.getElementById("password").value = "";
}

function getUserData() {
  return JSON.parse(localStorage.getItem(STORAGE_PREFIX + "user_" + currentUser));
}

function saveUserData(data) {
  localStorage.setItem(STORAGE_PREFIX + "user_" + currentUser, JSON.stringify(data));
}

function showAppView() {
  document.getElementById("auth-view").classList.add("hidden");
  document.getElementById("app-view").classList.remove("hidden");
  document.getElementById("welcome-title").textContent = `${currentUser} 的賬本`;
  renderRecords();
}

function addTransaction() {
  const type = document.getElementById("tx-type").value;
  const category = document.getElementById("tx-category").value;
  const amount = parseFloat(document.getElementById("tx-amount").value);
  const note = document.getElementById("tx-note").value.trim() || category;

  if (isNaN(amount) || amount <= 0) {
    alert("請輸入大於 0 的有效金額！");
    return;
  }

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const userData = getUserData();
  userData.transactions.unshift({
    id: Date.now(),
    type,
    category,
    amount,
    note,
    date: dateStr
  });

  saveUserData(userData);
  document.getElementById("tx-amount").value = "";
  document.getElementById("tx-note").value = "";
  renderRecords();
}

function deleteTransaction(id) {
  const userData = getUserData();
  userData.transactions = userData.transactions.filter(item => item.id !== id);
  saveUserData(userData);
  renderRecords();
}

function renderRecords() {
  const userData = getUserData();
  const filterCat = document.getElementById("filter-category").value;
  const listEl = document.getElementById("record-list");

  let totalIncome = 0;
  let totalExpense = 0;

  userData.transactions.forEach(tx => {
    if (tx.type === "income") totalIncome += tx.amount;
    else totalExpense += tx.amount;
  });

  const balance = totalIncome - totalExpense;
  document.getElementById("total-balance").textContent = `$${balance.toFixed(1)}`;
  document.getElementById("total-income").textContent = `+$${totalIncome.toFixed(1)}`;
  document.getElementById("total-expense").textContent = `-$${totalExpense.toFixed(1)}`;

  const filtered = filterCat === "ALL"
    ? userData.transactions
    : userData.transactions.filter(tx => tx.category === filterCat);

  if (filtered.length === 0) {
    listEl.innerHTML = `<li style="text-align:center; color:#94a3b8; padding:20px;">目前沒有符合條件的紀錄</li>`;
    return;
  }

  listEl.innerHTML = filtered.map(tx => {
    const isIncome = tx.type === "income";
    const sign = isIncome ? "+" : "-";
    const colorClass = isIncome ? "income-text" : "expense-text";
    return `
      <li class="record-item">
        <div class="record-info">
          <span class="record-title">[${tx.category}] ${tx.note}</span>
          <span class="record-meta">${tx.date}</span>
        </div>
        <div class="record-right">
          <strong class="${colorClass}">${sign}$${tx.amount.toFixed(1)}</strong>
          <button class="del-btn" onclick="deleteTransaction(${tx.id})">刪除</button>
        </div>
      </li>
    `;
  }).join("");
}

// 匯出 JSON 備份檔案
function exportBackup() {
  const userData = getUserData();
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(userData.transactions, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `${currentUser}_記賬備份_${new Date().toISOString().slice(0,10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

// 觸發選擇 JSON 檔案視窗
function triggerImport() {
  document.getElementById("import-file").click();
}

// 讀取並還原 JSON 備份
function handleImportFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const importedData = JSON.parse(e.target.result);

      // 驗證格式是否為正確的記賬陣列
      if (!Array.isArray(importedData)) {
        throw new Error("檔案格式不符，請選擇由本 App 匯出的 JSON 備份檔。");
      }

      const isValid = importedData.every(
        item => item && typeof item.amount === "number" && (item.type === "income" || item.type === "expense")
      );
      if (!isValid) {
        throw new Error("備份檔內容損毀或欄位不完整。");
      }

      const userData = getUserData();
      const shouldOverwrite = confirm(
        `成功讀取 ${importedData.length} 筆紀錄！\n\n` +
        `• 按「確定」：完全覆蓋目前賬本（適合新裝置還原）\n` +
        `• 按「取消」：與目前賬本合併（自動跳過重複紀錄）`
      );

      if (shouldOverwrite) {
        userData.transactions = importedData;
      } else {
        // 合併模式：透過 id 過濾重複項目，並依時間新到舊排序
        const existingIds = new Set(userData.transactions.map(tx => tx.id));
        const newItems = importedData.filter(tx => !existingIds.has(tx.id));
        userData.transactions = [...newItems, ...userData.transactions].sort((a, b) => b.id - a.id);
      }

      saveUserData(userData);
      renderRecords();
      alert("賬本資料已成功還原！");
    } catch (err) {
      alert("匯入失敗：" + err.message);
    } finally {
      // 清空 input 值，確保下次選同一個檔案也能正常觸發
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}