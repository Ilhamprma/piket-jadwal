// =======================
// Jadwal Piket - app.js
// =======================

const DAYS = ["Senin","Selasa","Rabu","Kamis","Jumat","Sabtu","Minggu"];
const STORAGE_KEY = "jadwal_piket_v1";

const $ = (sel) => document.querySelector(sel);

const elFormAddPerson = $("#formAddPerson");
const elPersonName = $("#personName");
const elPeopleList = $("#peopleList");
const elPeopleHint = $("#peopleHint");

const elFormSetSchedule = $("#formSetSchedule");
const elDaySelect = $("#daySelect");
const elPersonSelect = $("#personSelect");
const elScheduleHint = $("#scheduleHint");

const elScheduleTableBody = $("#scheduleTableBody");
const elStatusText = $("#statusText");

const elBtnReset = $("#btnReset");
const elBtnAuto = $("#btnAuto");

// ---- State ----
let state = {
  people: [],
  schedule: {} // { "Senin": "Nama", ... }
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

function renderDayOptions() {
  elDaySelect.innerHTML = DAYS.map(d => `<option value="${d}">${d}</option>`).join("");
}

function renderPeopleOptions() {
  if (state.people.length === 0) {
    elPersonSelect.innerHTML = `<option value="">(Tambahkan petugas dulu)</option>`;
    elPersonSelect.disabled = true;
  } else {
    elPersonSelect.disabled = false;
    elPersonSelect.innerHTML = `<option value="">-- Pilih petugas --</option>` +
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
    const assigned = state.schedule[day] || "";

    const tr = document.createElement("tr");

    const tdDay = document.createElement("td");
    tdDay.textContent = day;

    const tdPerson = document.createElement("td");
    tdPerson.innerHTML = assigned ? `<strong>${escapeHtml(assigned)}</strong>` : `<span class="badge">Belum diisi</span>`;

    const tdActions = document.createElement("td");
    tdActions.className = "right";

    const wrap = document.createElement("div");
    wrap.className = "actions";

    const btnEdit = document.createElement("button");
    btnEdit.className = "btn";
    btnEdit.textContent = "Edit";
    btnEdit.disabled = state.people.length === 0;
    btnEdit.addEventListener("click", () => {
      elDaySelect.value = day;
      elPersonSelect.value = assigned || "";
      elPersonSelect.focus();
      setStatus(`Mode edit: ${day}`);
    });

    const btnClear = document.createElement("button");
    btnClear.className = "btn btn-danger";
    btnClear.textContent = "Hapus Jadwal";
    btnClear.disabled = !assigned;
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
    : "Pilih hari & petugas, lalu simpan.";
}

// ---- Actions ----
function addPerson(nameRaw) {
  const name = normalizeName(nameRaw);
  if (!name) return setStatus("Nama tidak boleh kosong.");

  // Cek duplikat (case-insensitive)
  const exists = state.people.some(p => p.toLowerCase() === name.toLowerCase());
  if (exists) return setStatus("Nama itu sudah ada di daftar.");

  state.people.push(name);
  saveState();
  renderAll();
  setStatus(`Petugas ditambahkan: ${name}`);
}

function deletePerson(name) {
  // Hapus orang dari list
  state.people = state.people.filter(p => p !== name);

  // Hapus dari schedule jika dipakai
  for (const day of DAYS) {
    if (state.schedule[day] === name) delete state.schedule[day];
  }

  saveState();
  renderAll();
  setStatus(`Petugas dihapus: ${name} (jadwal terkait dibersihkan)`);
}

function setSchedule(day, person) {
  if (!day) return setStatus("Hari belum dipilih.");
  if (!person) return setStatus("Petugas belum dipilih.");
  if (!state.people.includes(person)) return setStatus("Petugas tidak valid.");

  state.schedule[day] = person;
  saveState();
  renderAll();
  setStatus(`Jadwal disimpan: ${day} = ${person}`);
}

function clearScheduleForDay(day) {
  delete state.schedule[day];
  saveState();
  renderAll();
  setStatus(`Jadwal untuk ${day} dihapus.`);
}

function autoGenerate() {
  if (state.people.length === 0) return setStatus("Tidak bisa auto-generate: belum ada petugas.");

  // Rotasi sederhana: urut people, isi hari 1..7
  const people = [...state.people];
  const newSchedule = {};

  for (let i = 0; i < DAYS.length; i++) {
    newSchedule[DAYS[i]] = people[i % people.length];
  }

  state.schedule = newSchedule;
  saveState();
  renderAll();
  setStatus("Jadwal berhasil di-generate otomatis (rotasi).");
}

function resetAll() {
  localStorage.removeItem(STORAGE_KEY);
  state = { people: [], schedule: {} };
  renderAll();
  setStatus("Semua data di-reset.");
}

// ---- Render all ----
function renderAll() {
  renderDayOptions();
  renderPeopleOptions();
  renderPeopleList();
  renderScheduleTable();
}

// ---- Utilities ----
function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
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
  setSchedule(day, person);
});

elBtnAuto.addEventListener("click", autoGenerate);
elBtnReset.addEventListener("click", resetAll);

// ---- Init ----
loadState();
renderAll();
setStatus("Aplikasi siap. Tambahkan petugas, lalu isi jadwal.");