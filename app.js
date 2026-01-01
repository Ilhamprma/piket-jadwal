// =======================
// Jadwal Piket - app.js (multi petugas per hari)
// =======================

const DAYS = ["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const STORAGE_KEY = "jadwal_piket_v2";

const $ = (sel) => document.querySelector(sel);

const elFormAddPerson = $("#formAddPerson");
const elPersonName = $("#personName");
const elPeopleList = $("#peopleList");
const elPeopleHint = $("#peopleHint");

const elFormSetSchedule = $("#formSetSchedule");
const elDaySelect = $("#daySelect");
const elPersonSelect = $("#personSelect");
const elCountSelect = $("#countSelect");
const elScheduleHint = $("#scheduleHint");

const elScheduleTableBody = $("#scheduleTableBody");
const elStatusText = $("#statusText");

const elBtnReset = $("#btnReset");
const elBtnAuto = $("#btnAuto");

// ---- State ----
let state = {
  people: [],
  schedule: {} // { "Senin": ["A","B"], ... } max 4
};

// ---- Storage helpers ----
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      state.people = Array.isArray(parsed.people) ? parsed.people : [];
      state.schedule = parsed.schedule && typeof parsed.schedule === "object" ? parsed.schedule : {};
    }
  } catch (e) {
    console.warn("Gagal load state:", e);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ---- UI helpers ----
function setStatus(msg) {
  elStatusText.textContent = msg;
}

function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderDayOptions() {
  elDaySelect.innerHTML = DAYS.map(d => `<option value="${d}">${d}</option>`).join("");
}

function renderPeopleOptions() {
  if (state.people.length === 0) {
    elPersonSelect.innerHTML = `<option value="">(Tambahkan petugas dulu)</option>`;
    elPersonSelect.disabled = true;
  } else {
    elPersonSelect.disabled = false;
    elPersonSelect.innerHTML =
      `<option value="">-- Pilih petugas --</option>` +
      state.people.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
  }
}

function renderPeopleList() {
  elPeopleList.innerHTML = "";
  elPeopleHint.style.display = state.people.length === 0 ? "block" : "none";

  state.people.forEach((name, idx) => {
    const li = document.createElement("li");
    li.className = "list-item";

    const left = document.createElement("div");
    left.innerHTML = `<strong>${escapeHtml(name)}</strong> <span class="badge">#${idx + 1}</span>`;

    const btnDel = document.createElement("button");
    btnDel.className = "btn btn-danger";
    btnDel.textContent = "Hapus";
    btnDel.addEventListener("click", () => deletePerson(name));

    li.appendChild(left);
    li.appendChild(btnDel);
    elPeopleList.appendChild(li);
  });
}

function renderScheduleTable() {
  elScheduleTableBody.innerHTML = "";

  DAYS.forEach(day => {
    const assignedArr = Array.isArray(state.schedule[day]) ? state.schedule[day] : [];
    const assignedText = assignedArr.length
      ? assignedArr.map(n => `<span class="pill">${escapeHtml(n)}</span>`).join(" ")
      : `<span class="badge">Belum diisi</span>`;

    const tr = document.createElement("tr");

    const tdDay = document.createElement("td");
    tdDay.textContent = day;

    const tdPerson = document.createElement("td");
    tdPerson.innerHTML = assignedText;

    const tdActions = document.createElement("td");
    tdActions.className = "right";

    const wrap = document.createElement("div");
    wrap.className = "actions";

    const btnEdit = document.createElement("button");
    btnEdit.className = "btn";
    btnEdit.textContent = "Tambah Petugas";
    btnEdit.disabled = state.people.length === 0;
    btnEdit.addEventListener("click", () => {
      elDaySelect.value = day;
      elPersonSelect.value = "";
      elPersonSelect.focus();
      setStatus(`Tambah petugas untuk: ${day}`);
    });

    const btnClear = document.createElement("button");
    btnClear.className = "btn btn-danger";
    btnClear.textContent = "Hapus Semua";
    btnClear.disabled = assignedArr.length === 0;
    btnClear.addEventListener("click", () => clearScheduleForDay(day));

    wrap.appendChild(btnEdit);
    wrap.appendChild(btnClear);
    tdActions.appendChild(wrap);

    tr.appendChild(tdDay);
    tr.appendChild(tdPerson);
    tr.appendChild(tdActions);
    elScheduleTableBody.appendChild(tr);
  });

  elScheduleHint.textContent = state.people.length === 0
    ? "Tambahkan petugas dulu, baru bisa isi jadwal."
    : "Pilih hari, pilih petugas, lalu simpan (2–4 per hari).";
}

function renderAll() {
  renderDayOptions();
  renderPeopleOptions();
  renderPeopleList();
  renderScheduleTable();
}

// ---- Actions ----
function addPerson(nameRaw) {
  const name = normalizeName(nameRaw);
  if (!name) return setStatus("Nama tidak boleh kosong.");

  const exists = state.people.some(p => p.toLowerCase() === name.toLowerCase());
  if (exists) return setStatus("Nama itu sudah ada di daftar.");

  state.people.push(name);
  saveState();
  renderAll();
  setStatus(`Petugas ditambahkan: ${name}`);
}

function deletePerson(name) {
  state.people = state.people.filter(p => p !== name);

  // Hapus dari schedule jika dipakai
  for (const day of DAYS) {
    const arr = Array.isArray(state.schedule[day]) ? state.schedule[day] : [];
    const filtered = arr.filter(n => n !== name);
    if (filtered.length === 0) delete state.schedule[day];
    else state.schedule[day] = filtered;
  }

  saveState();
  renderAll();
  setStatus(`Petugas dihapus: ${name}`);
}

function clearScheduleForDay(day) {
  delete state.schedule[day];
  saveState();
  renderAll();
  setStatus(`Jadwal untuk ${day} dihapus.`);
}

// Simpan jadwal: minimal 2, maksimal 4 petugas per hari.
// Logika: setiap klik Simpan = menambahkan 1 petugas ke hari itu.
// Kalau sudah mencapai target jumlah (countSelect), akan dicegah.
function addScheduleMember(day, person, targetCount) {
  if (!day) return setStatus("Hari belum dipilih.");
  if (!person) return setStatus("Petugas belum dipilih.");
  if (!state.people.includes(person)) return setStatus("Petugas tidak valid.");

  const count = Number(targetCount || 2);
  if (![2,3,4].includes(count)) return setStatus("Jumlah petugas harus 2–4.");

  const current = Array.isArray(state.schedule[day]) ? state.schedule[day] : [];

  // Cegah duplikat
  if (current.includes(person)) return setStatus(`${person} sudah ada di ${day}.`);

  // Maks 4
  if (current.length >= 4) return setStatus(`Maksimal 4 petugas untuk ${day}.`);

  // Biar minimal 2 itu tercapai: user tinggal menambah sampai >=2.
  // Kita juga batasi sesuai pilihan countSelect.
  if (current.length >= count) {
    return setStatus(`Target ${count} petugas untuk ${day} sudah terpenuhi.`);
  }

  const updated = [...current, person];
  state.schedule[day] = updated;

  saveState();
  renderAll();

  if (updated.length < 2) {
    setStatus(`Ditambahkan: ${person}. Tambah lagi sampai minimal 2 petugas untuk ${day}.`);
  } else if (updated.length < count) {
    setStatus(`Ditambahkan: ${person}. Tambah ${count - updated.length} lagi untuk ${day}.`);
  } else {
    setStatus(`Jadwal ${day} lengkap (${count} petugas).`);
  }
}

function autoGenerate() {
  if (state.people.length < 2) return setStatus("Auto-generate butuh minimal 2 petugas di daftar.");

  // Default auto: 2 petugas per hari (bisa kamu ubah jadi 3/4)
  const perDay = 2;

  const people = [...state.people];
  const newSchedule = {};

  let idx = 0;
  for (const day of DAYS) {
    const arr = [];
    for (let j = 0; j < perDay; j++) {
      arr.push(people[idx % people.length]);
      idx++;
    }
    newSchedule[day] = arr;
  }

  state.schedule = newSchedule;
  saveState();
  renderAll();
  setStatus(`Jadwal auto-generate selesai (${perDay} petugas per hari).`);
}

function resetAll() {
  localStorage.removeItem(STORAGE_KEY);
  state = { people: [], schedule: {} };
  renderAll();
  setStatus("Semua data di-reset.");
}

// ---- Event listeners ----
elFormAddPerson.addEventListener("submit", (e) => {
  e.preventDefault();
  addPerson(elPersonName.value);
  elPersonName.value = "";
  elPersonName.focus();
});

elFormSetSchedule.addEventListener("submit", (e) => {
  e.preventDefault();
  const day = elDaySelect.value;
  const person = elPersonSelect.value;
  const count = elCountSelect ? elCountSelect.value : "2";
  addScheduleMember(day, person, count);
});

elBtnAuto.addEventListener("click", autoGenerate);
elBtnReset.addEventListener("click", resetAll);

// ---- Init ----
loadState();
renderAll();
setStatus("Aplikasi siap. Tambahkan petugas, lalu isi jadwal (2–4 per hari).");
