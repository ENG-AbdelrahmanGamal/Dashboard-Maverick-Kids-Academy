import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const courses = [
  "G1 Coding block",
  "G2 MIT mobile",
  "G3 Coding (text)",
  "G4 python",
  "G5 UI & UX",
  "G6 mobile flutter",
  "G7 Game Level 1",
  "G8 Game Level 2",
  "G9 ML level 1",
  "G10 ML Level 2"
];

const specializations = [
  "All Specializations",
  "Coding block",
  "MIT mobile",
  "Coding text",
  "Python",
  "UI & UX",
  "Mobile Flutter",
  "Game Development",
  "Machine Learning"
];

const subscriptions = ["Free Session", "3 Months", "6 Months", "1 Year"];
const paymentStatus = ["Paid", "Not Paid"];
const taskStatusList = ["All Done", "Some Done", "Not Done"];
const days = ["Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

let app;
let db;
let auth;
let currentUser = null;
let currentUserProfile = null;
let currentRole = null;
let unsubscribers = [];

let groups = [];
let tutors = [];
let users = [];
let sessionReports = [];

const statusBox = document.getElementById("firebaseStatus");
const authPage = document.getElementById("authPage");
const dashboardApp = document.getElementById("dashboardApp");
const authMessage = document.getElementById("authMessage");

function setStatus(message, type = "") {
  statusBox.textContent = message;
  statusBox.className = `firebase-status ${type}`;
}

function setAuthMessage(message, isOk = false) {
  authMessage.textContent = message;
  authMessage.style.color = isOk ? "#166534" : "#c72727";
}

function requireFirebaseConfig() {
  return !firebaseConfig.apiKey.includes("PASTE_");
}

async function initFirebase() {
  try {
    if (!requireFirebaseConfig()) {
      authPage.classList.remove("hidden");
      dashboardApp.classList.add("hidden");
      setAuthMessage("Firebase config is missing. Open firebase-config.js and paste your config.");
      return;
    }

    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);

    onAuthStateChanged(auth, async (user) => {
      clearListeners();

      if (!user) {
        currentUser = null;
        currentUserProfile = null;
        currentRole = null;
        authPage.classList.remove("hidden");
        dashboardApp.classList.add("hidden");
        return;
      }

      currentUser = user;
      await loadCurrentUserProfile();
      authPage.classList.add("hidden");
      dashboardApp.classList.remove("hidden");
      applyRoleUI();
      listenToFirestore();
    });
  } catch (error) {
    console.error(error);
    setAuthMessage(error.message);
  }
}

async function loadCurrentUserProfile() {
  const userRef = doc(db, "users", currentUser.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    await setDoc(userRef, {
      uid: currentUser.uid,
      email: currentUser.email,
      name: currentUser.displayName || currentUser.email,
      role: "tutor",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    currentUserProfile = {
      uid: currentUser.uid,
      email: currentUser.email,
      name: currentUser.displayName || currentUser.email,
      role: "tutor"
    };
  } else {
    currentUserProfile = snap.data();
  }

  currentRole = currentUserProfile.role || "tutor";
}

function isAdmin() {
  return currentRole === "admin";
}

function applyRoleUI() {
  document.getElementById("userInfo").textContent =
    `${currentUserProfile.name || currentUser.email} | ${currentRole.toUpperCase()}`;

  document.querySelectorAll(".admin-only").forEach((el) => {
    el.classList.toggle("admin-hidden", !isAdmin());
  });

  document.querySelectorAll(".admin-only-cell").forEach((el) => {
    el.classList.toggle("admin-hidden", !isAdmin());
  });

  if (isAdmin()) {
    setStatus("Connected as Admin. You can manage all dashboard pages.", "ok");
    showPage("roadmapPage");
    document.getElementById("sessionHint").textContent = "Admin can view, filter, export, and manage all session reports.";
  } else {
    setStatus("Connected as Tutor. You can only see your assigned groups and submit your own session reports.", "ok");
    showPage("sessionsPage");
    document.getElementById("sessionHint").textContent = "Tutor mode: you can only submit and see your own session reports.";
  }
}

function showPage(pageId) {
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));

  const page = document.getElementById(pageId);
  if (page) page.classList.add("active");

  const btn = document.querySelector(`.nav-btn[data-page="${pageId}"]`);
  if (btn) btn.classList.add("active");
}

function clearListeners() {
  unsubscribers.forEach((unsubscribe) => unsubscribe());
  unsubscribers = [];
}

/* Auth UI */
document.getElementById("showLoginBtn").addEventListener("click", () => toggleAuthForm("login"));
document.getElementById("showRegisterBtn").addEventListener("click", () => toggleAuthForm("register"));

function toggleAuthForm(type) {
  document.getElementById("showLoginBtn").classList.toggle("active", type === "login");
  document.getElementById("showRegisterBtn").classList.toggle("active", type === "register");
  document.getElementById("loginForm").classList.toggle("active", type === "login");
  document.getElementById("registerForm").classList.toggle("active", type === "register");
  setAuthMessage("");
}

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    setAuthMessage("");
    await signInWithEmailAndPassword(
      auth,
      document.getElementById("loginEmail").value.trim(),
      document.getElementById("loginPassword").value
    );
  } catch (error) {
    setAuthMessage(error.message);
  }
});

document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    setAuthMessage("");

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;
    const specialization = document.getElementById("registerSpecialization").value;

    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });

    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      email,
      name,
      role: "tutor",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await setDoc(doc(db, "tutors", cred.user.uid), {
      uid: cred.user.uid,
      email,
      name,
      specialization,
      hourlyRate: 0,
      contact: "",
      notes: "Registered tutor account",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    setAuthMessage("Tutor account created successfully. You can now login.", true);
  } catch (error) {
    setAuthMessage(error.message);
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
});

/* Navigation */
document.querySelectorAll(".nav-btn").forEach((button) => {
  button.addEventListener("click", () => {
    if (!isAdmin() && button.dataset.page !== "sessionsPage") return;
    showPage(button.dataset.page);
  });
});

/* Firestore listeners */
function listenToFirestore() {
  if (isAdmin()) {
    unsubscribers.push(onSnapshot(collection(db, "users"), (snapshot) => {
      users = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderUsers();
    }));

    unsubscribers.push(onSnapshot(collection(db, "tutors"), (snapshot) => {
      tutors = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderTutors();
      updateTutorDropdowns();
      renderGroups();
      renderSessions();
      renderPayroll();
    }));

    unsubscribers.push(onSnapshot(collection(db, "groups"), (snapshot) => {
      groups = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderGroups();
      updateGroupDropdowns();
      renderSessions();
      renderPayroll();
    }));

    unsubscribers.push(onSnapshot(collection(db, "sessionReports"), (snapshot) => {
      sessionReports = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderSessions();
      renderPayroll();
    }));

    unsubscribers.push(onSnapshot(doc(db, "settings", "roadmap"), (snapshot) => {
      const data = snapshot.exists() ? snapshot.data().items || [] : [];
      loadRoadmapFromData(data);
      updateProgress();
    }));
  } else {
    unsubscribers.push(onSnapshot(doc(db, "tutors", currentUser.uid), (snapshot) => {
      tutors = snapshot.exists() ? [{ id: snapshot.id, ...snapshot.data() }] : [];
      updateTutorDropdowns();
      renderSessions();
    }));

    unsubscribers.push(onSnapshot(collection(db, "groups"), (snapshot) => {
      groups = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((g) => g.tutorUid === currentUser.uid);
      updateGroupDropdowns();
      renderSessions();
    }));

    unsubscribers.push(onSnapshot(collection(db, "sessionReports"), (snapshot) => {
      sessionReports = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.tutorUid === currentUser.uid);
      renderSessions();
    }));
  }
}

/* Helpers */
function optionList(items, selected = "") {
  return items.map((item) => `<option value="${escapeAttr(item)}" ${selected === item ? "selected" : ""}>${escapeText(item)}</option>`).join("");
}

function optionListObjects(items, selectedUid = "") {
  return items.map((item) => `<option value="${escapeAttr(item.uid || item.id)}" ${selectedUid === (item.uid || item.id) ? "selected" : ""}>${escapeText(item.name || item.email || item.uid)}</option>`).join("");
}

function escapeAttr(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function money(value) {
  return Number(value || 0).toFixed(2);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/* Dropdown Filters */
function fillStaticDropdowns() {
  document.getElementById("filterGroupCourse").innerHTML = `<option value="">All Courses</option>` + optionList(courses);
  document.getElementById("filterSessionCourse").innerHTML = `<option value="">All Courses</option>` + optionList(courses);
}

function updateTutorDropdowns() {
  const tutorNames = tutors.map((t) => t.name).filter(Boolean);
  document.getElementById("filterGroupTutor").innerHTML = `<option value="">All Tutors</option>` + optionList(tutorNames);
  document.getElementById("filterSessionTutor").innerHTML = `<option value="">All Tutors</option>` + optionList(tutorNames);
  document.getElementById("payrollTutor").innerHTML = `<option value="">All Tutors</option>` + optionList(tutorNames);
}

function updateGroupDropdowns() {
  const groupNames = groups.map((g) => g.name).filter(Boolean);
  document.getElementById("filterSessionGroup").innerHTML = `<option value="">All Groups</option>` + optionList(groupNames);
}

/* Roadmap */
const coursesContainer = document.getElementById("coursesContainer");
const overallProgress = document.getElementById("overallProgress");
const overallText = document.getElementById("overallText");

function createRoadmap() {
  coursesContainer.innerHTML = "";

  courses.forEach((courseName, courseIndex) => {
    const courseCard = document.createElement("div");
    courseCard.className = "course-card";
    courseCard.dataset.courseIndex = courseIndex;

    courseCard.innerHTML = `
      <div class="course-header">
        <img src="logo.png" class="course-logo" alt="Maverick Logo" />
        <h2 class="course-title">${courseName}</h2>
        <div class="progress"><div class="progress-fill course-fill"></div></div>
        <div class="course-progress-text">0%</div>
      </div>
      <div class="sessions-grid"></div>
    `;

    const sessionsGrid = courseCard.querySelector(".sessions-grid");

    for (let sessionNumber = 1; sessionNumber <= 12; sessionNumber++) {
      const sessionCard = document.createElement("div");
      sessionCard.className = "session-card";
      sessionCard.dataset.courseIndex = courseIndex;
      sessionCard.dataset.sessionNumber = sessionNumber;

      sessionCard.innerHTML = `
        <div class="session-title">
          <span>Session ${sessionNumber}</span>
          <span class="badge">0/3</span>
        </div>
        <label class="check-row"><input type="checkbox" class="material-check" data-type="slides" /> Slides Done</label>
        <label class="check-row"><input type="checkbox" class="material-check" data-type="project" /> Project Done</label>
        <label class="check-row"><input type="checkbox" class="material-check" data-type="resources" /> Resources Done</label>
        <textarea class="session-notes" placeholder="Session notes..."></textarea>
      `;

      sessionsGrid.appendChild(sessionCard);
    }

    coursesContainer.appendChild(courseCard);
  });

  document.querySelectorAll(".material-check, .session-notes").forEach((input) => {
    input.addEventListener("change", updateProgress);
    input.addEventListener("input", updateProgress);
  });

  updateProgress();
}

function getRoadmapData() {
  return Array.from(document.querySelectorAll(".session-card")).map((card) => ({
    courseIndex: Number(card.dataset.courseIndex),
    sessionNumber: Number(card.dataset.sessionNumber),
    slides: card.querySelector('[data-type="slides"]').checked,
    project: card.querySelector('[data-type="project"]').checked,
    resources: card.querySelector('[data-type="resources"]').checked,
    notes: card.querySelector(".session-notes").value
  }));
}

function loadRoadmapFromData(data) {
  data.forEach((item) => {
    const card = document.querySelector(`.session-card[data-course-index="${item.courseIndex}"][data-session-number="${item.sessionNumber}"]`);
    if (!card) return;
    card.querySelector('[data-type="slides"]').checked = !!item.slides;
    card.querySelector('[data-type="project"]').checked = !!item.project;
    card.querySelector('[data-type="resources"]').checked = !!item.resources;
    card.querySelector(".session-notes").value = item.notes || "";
  });
}

async function saveRoadmap() {
  if (!isAdmin()) return;
  await setDoc(doc(db, "settings", "roadmap"), {
    items: getRoadmapData(),
    updatedAt: serverTimestamp()
  });
  alert("Roadmap saved.");
}

async function resetRoadmap() {
  if (!isAdmin()) return;
  if (!confirm("Reset roadmap progress?")) return;
  await setDoc(doc(db, "settings", "roadmap"), {
    items: [],
    updatedAt: serverTimestamp()
  });
  createRoadmap();
}

function updateProgress() {
  let totalItems = 0;
  let completedItems = 0;

  document.querySelectorAll(".course-card").forEach((courseCard) => {
    let courseTotal = 0;
    let courseCompleted = 0;

    courseCard.querySelectorAll(".session-card").forEach((sessionCard) => {
      const checks = sessionCard.querySelectorAll(".material-check");
      const done = Array.from(checks).filter((check) => check.checked).length;

      totalItems += checks.length;
      completedItems += done;
      courseTotal += checks.length;
      courseCompleted += done;

      sessionCard.querySelector(".badge").textContent = `${done}/3`;
      sessionCard.classList.toggle("done", done === 3);
    });

    const coursePercent = courseTotal === 0 ? 0 : Math.round((courseCompleted / courseTotal) * 100);
    courseCard.querySelector(".course-fill").style.width = `${coursePercent}%`;
    courseCard.querySelector(".course-progress-text").textContent = `${coursePercent}%`;
  });

  const overallPercent = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);
  overallProgress.style.width = `${overallPercent}%`;
  overallText.textContent = `${overallPercent}% completed — ${completedItems}/${totalItems} items done`;
}

/* Users */
function renderUsers() {
  if (!isAdmin()) return;
  const usersBody = document.getElementById("usersBody");
  usersBody.innerHTML = "";

  users.forEach((user) => {
    const tr = document.createElement("tr");
    tr.dataset.uid = user.uid || user.id;

    tr.innerHTML = `
      <td>${escapeText(user.name || "")}</td>
      <td>${escapeText(user.email || "")}</td>
      <td><input class="cell-input readonly-field" readonly value="${escapeAttr(user.uid || user.id)}" /></td>
      <td>
        <select class="cell-select user-role">
          <option value="admin" ${user.role === "admin" ? "selected" : ""}>admin</option>
          <option value="tutor" ${user.role === "tutor" ? "selected" : ""}>tutor</option>
        </select>
      </td>
      <td><button class="row-save-btn">Save</button></td>
    `;

    tr.querySelector(".row-save-btn").addEventListener("click", async () => {
      await setDoc(doc(db, "users", tr.dataset.uid), {
        role: tr.querySelector(".user-role").value,
        updatedAt: serverTimestamp()
      }, { merge: true });
      alert("Role updated.");
    });

    usersBody.appendChild(tr);
  });
}

/* Tutors */
const tutorsBody = document.getElementById("tutorsBody");

function renderTutors() {
  if (!isAdmin()) return;
  tutorsBody.innerHTML = "";
  tutors.forEach((tutor) => createTutorRow(tutor));
}

function createTutorRow(tutor = {}) {
  const tr = document.createElement("tr");
  tr.className = "tutor-row";
  tr.dataset.id = tutor.id || "";

  tr.innerHTML = `
    <td><input class="cell-input tutor-name" value="${escapeAttr(tutor.name || "")}" placeholder="Tutor name" /></td>
    <td><input class="cell-input tutor-uid" value="${escapeAttr(tutor.uid || tutor.id || "")}" placeholder="Auth UID" /></td>
    <td><input class="cell-input tutor-email" value="${escapeAttr(tutor.email || "")}" placeholder="Tutor email" /></td>
    <td><select class="cell-select tutor-specialization">${optionList(specializations, tutor.specialization || "All Specializations")}</select></td>
    <td><input class="cell-input tutor-rate" type="number" min="0" step="0.01" value="${escapeAttr(tutor.hourlyRate ?? 0)}" /></td>
    <td><input class="cell-input tutor-contact" value="${escapeAttr(tutor.contact || "")}" placeholder="Phone / email" /></td>
    <td><textarea class="cell-textarea tutor-notes" placeholder="Notes">${escapeText(tutor.notes || "")}</textarea></td>
    <td><button class="row-save-btn">Save</button></td>
    <td><button class="row-delete-btn">Delete</button></td>
  `;

  tr.querySelector(".row-save-btn").addEventListener("click", () => saveTutorRow(tr));
  tr.querySelector(".row-delete-btn").addEventListener("click", () => deleteTutorRow(tr));

  tutorsBody.appendChild(tr);
}

async function saveTutorRow(row) {
  if (!isAdmin()) return;

  const uid = row.querySelector(".tutor-uid").value.trim();

  const data = {
    uid,
    name: row.querySelector(".tutor-name").value.trim(),
    email: row.querySelector(".tutor-email").value.trim(),
    specialization: row.querySelector(".tutor-specialization").value,
    hourlyRate: Number(row.querySelector(".tutor-rate").value || 0),
    contact: row.querySelector(".tutor-contact").value.trim(),
    notes: row.querySelector(".tutor-notes").value.trim(),
    updatedAt: serverTimestamp()
  };

  if (!data.name || !uid) {
    alert("Tutor name and Auth UID are required.");
    return;
  }

  await setDoc(doc(db, "tutors", uid), data, { merge: true });
  await setDoc(doc(db, "users", uid), {
    uid,
    email: data.email,
    name: data.name,
    role: "tutor",
    updatedAt: serverTimestamp()
  }, { merge: true });
}

async function deleteTutorRow(row) {
  if (!isAdmin()) return;
  if (!row.dataset.id) {
    row.remove();
    return;
  }
  if (!confirm("Delete this tutor profile?")) return;
  await deleteDoc(doc(db, "tutors", row.dataset.id));
}

/* Groups */
const groupsBody = document.getElementById("groupsBody");

function renderGroups() {
  if (!isAdmin()) return;
  groupsBody.innerHTML = "";
  getFilteredGroups().forEach((group) => createGroupRow(group));
  updateGroupsSummary();
}

function createGroupRow(group = {}) {
  const tr = document.createElement("tr");
  tr.className = "group-row";
  tr.dataset.id = group.id || "";

  tr.innerHTML = `
    <td><input class="cell-input group-name" value="${escapeAttr(group.name || "")}" placeholder="Group name" /></td>
    <td><select class="cell-select group-course">${optionList(courses, group.course || courses[0])}</select></td>
    <td><select class="cell-select group-day">${optionList(days, group.day || "Friday")}</select></td>
    <td><input class="cell-input group-time" type="time" value="${escapeAttr(group.time || "")}" /></td>
    <td><select class="cell-select group-duration">${optionList(["30 min", "1 hour", "1.5 hours", "2 hours"], group.duration || "1 hour")}</select></td>
    <td><select class="cell-select group-subscription">${optionList(subscriptions, group.subscription || "Free Session")}</select></td>
    <td><select class="cell-select group-payment">${optionList(paymentStatus, group.payment || "Not Paid")}</select></td>
    <td><textarea class="cell-textarea group-students" placeholder="Student 1&#10;Student 2">${escapeText(group.studentsNames || "")}</textarea></td>
    <td style="text-align:center"><input class="checkbox group-private" type="checkbox" ${group.isPrivate ? "checked" : ""} /></td>
    <td><select class="cell-select group-tutor">${optionListObjects(tutors, group.tutorUid || "")}</select></td>
    <td><textarea class="cell-textarea group-notes" placeholder="Notes">${escapeText(group.notes || "")}</textarea></td>
    <td><button class="row-save-btn">Save</button></td>
    <td><button class="row-delete-btn">Delete</button></td>
  `;

  tr.querySelector(".row-save-btn").addEventListener("click", () => saveGroupRow(tr));
  tr.querySelector(".row-delete-btn").addEventListener("click", () => deleteGroupRow(tr));

  groupsBody.appendChild(tr);
}

function getFilteredGroups() {
  if (!isAdmin()) return groups.filter((g) => g.tutorUid === currentUser.uid);

  const course = document.getElementById("filterGroupCourse").value;
  const subscription = document.getElementById("filterGroupSubscription").value;
  const payment = document.getElementById("filterGroupPayment").value;
  const tutorName = document.getElementById("filterGroupTutor").value;
  const search = document.getElementById("filterGroupSearch").value.trim().toLowerCase();

  return groups.filter((g) => {
    const text = `${g.name || ""} ${g.studentsNames || ""}`.toLowerCase();
    return (!course || g.course === course)
      && (!subscription || g.subscription === subscription)
      && (!payment || g.payment === payment)
      && (!tutorName || g.tutor === tutorName)
      && (!search || text.includes(search));
  });
}

async function saveGroupRow(row) {
  if (!isAdmin()) return;

  const tutorUid = row.querySelector(".group-tutor").value;
  const tutor = tutors.find((t) => (t.uid || t.id) === tutorUid);

  const studentsNames = row.querySelector(".group-students").value.trim();

  const data = {
    name: row.querySelector(".group-name").value.trim(),
    course: row.querySelector(".group-course").value,
    day: row.querySelector(".group-day").value,
    time: row.querySelector(".group-time").value,
    duration: row.querySelector(".group-duration").value,
    subscription: row.querySelector(".group-subscription").value,
    payment: row.querySelector(".group-payment").value,
    studentsNames,
    studentsCount: studentsNames.split("\n").filter((s) => s.trim()).length,
    isPrivate: row.querySelector(".group-private").checked,
    tutorUid,
    tutor: tutor?.name || "",
    notes: row.querySelector(".group-notes").value.trim(),
    updatedAt: serverTimestamp()
  };

  if (!data.name || !data.tutorUid) {
    alert("Group name and tutor are required.");
    return;
  }

  if (row.dataset.id) {
    await setDoc(doc(db, "groups", row.dataset.id), data, { merge: true });
  } else {
    await addDoc(collection(db, "groups"), { ...data, createdAt: serverTimestamp() });
  }
}

async function deleteGroupRow(row) {
  if (!isAdmin()) return;
  if (!row.dataset.id) {
    row.remove();
    return;
  }
  if (!confirm("Delete this group?")) return;
  await deleteDoc(doc(db, "groups", row.dataset.id));
}

function updateGroupsSummary() {
  if (!isAdmin()) return;
  const filtered = getFilteredGroups();
  document.getElementById("groupsTotal").textContent = filtered.length;
  document.getElementById("groupsPrivate").textContent = filtered.filter((g) => g.isPrivate).length;
  document.getElementById("groupsPaid").textContent = filtered.filter((g) => g.payment === "Paid").length;
  document.getElementById("groupsNotPaid").textContent = filtered.filter((g) => g.payment === "Not Paid").length;
  document.getElementById("groupsStudents").textContent = filtered.reduce((sum, g) => sum + Number(g.studentsCount || 0), 0);
}

/* Session Reports */
const sessionsBody = document.getElementById("sessionsBody");

function renderSessions() {
  sessionsBody.innerHTML = "";
  getFilteredSessions().forEach((report) => createSessionRow(report));
  updateSessionSummary();
}

function createSessionRow(report = {}) {
  const tr = document.createElement("tr");
  tr.className = "session-report-row";
  tr.dataset.id = report.id || "";

  const availableGroups = isAdmin() ? groups : groups.filter((g) => g.tutorUid === currentUser.uid);
  const selectedGroupId = report.groupId || availableGroups[0]?.id || "";
  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || availableGroups[0];
  const tutorUid = isAdmin() ? (report.tutorUid || selectedGroup?.tutorUid || tutors[0]?.uid || tutors[0]?.id || "") : currentUser.uid;
  const tutor = tutors.find((t) => (t.uid || t.id) === tutorUid) || tutors[0];

  tr.innerHTML = `
    <td><input class="cell-input report-date" type="date" value="${escapeAttr(report.date || today())}" /></td>
    <td><input class="cell-input report-session-number" type="number" min="1" value="${escapeAttr(report.sessionNumber || 1)}" /></td>
    <td><select class="cell-select report-group">${availableGroups.map((g) => `<option value="${escapeAttr(g.id)}" ${selectedGroupId === g.id ? "selected" : ""}>${escapeText(g.name)}</option>`).join("")}</select></td>
    <td><input class="cell-input report-course readonly-field" readonly value="${escapeAttr(report.course || selectedGroup?.course || courses[0])}" /></td>
    <td class="admin-only-cell"><select class="cell-select report-tutor">${optionListObjects(tutors, tutorUid)}</select></td>
    <td><input class="cell-input report-duration" type="number" min="0" step="0.25" value="${escapeAttr(report.durationHours ?? 1)}" /></td>
    <td class="admin-only-cell"><input class="cell-input report-rate" type="number" min="0" step="0.01" value="${escapeAttr(report.rate ?? getTutorRate(tutorUid))}" /></td>
    <td class="admin-only-cell"><input class="cell-input report-pay readonly-field" type="number" readonly value="${escapeAttr(report.pay ?? 0)}" /></td>
    <td><textarea class="cell-textarea students-evaluation report-evaluation" placeholder="Student name | Evaluation | Task done?&#10;Ahmed | Excellent | Yes">${escapeText(report.studentsEvaluation || "")}</textarea></td>
    <td><select class="cell-select report-task-status">${optionList(taskStatusList, report.taskStatus || "Some Done")}</select></td>
    <td><textarea class="cell-textarea report-notes" placeholder="Session notes">${escapeText(report.notes || "")}</textarea></td>
    <td><button class="row-save-btn">Save</button></td>
    <td><button class="row-delete-btn">Delete</button></td>
  `;

  if (!isAdmin()) {
    tr.querySelectorAll(".admin-only-cell").forEach((el) => el.classList.add("admin-hidden"));
  }

  const updateFromGroup = () => {
    const group = groups.find((g) => g.id === tr.querySelector(".report-group").value);
    if (!group) return;

    tr.querySelector(".report-course").value = group.course || "";
    const tutorSelect = tr.querySelector(".report-tutor");
    if (tutorSelect && isAdmin()) {
      tutorSelect.value = group.tutorUid || "";
      tr.querySelector(".report-rate").value = getTutorRate(group.tutorUid);
      calculate();
    }
  };

  const calculate = () => {
    if (!isAdmin()) return;
    const duration = Number(tr.querySelector(".report-duration").value || 0);
    const rate = Number(tr.querySelector(".report-rate").value || 0);
    tr.querySelector(".report-pay").value = money(duration * rate);
  };

  tr.querySelector(".report-group").addEventListener("change", updateFromGroup);

  const tutorSelect = tr.querySelector(".report-tutor");
  if (tutorSelect) {
    tutorSelect.addEventListener("change", () => {
      tr.querySelector(".report-rate").value = getTutorRate(tutorSelect.value);
      calculate();
    });
  }

  tr.querySelector(".report-duration").addEventListener("input", calculate);
  const rateField = tr.querySelector(".report-rate");
  if (rateField) rateField.addEventListener("input", calculate);

  tr.querySelector(".row-save-btn").addEventListener("click", () => saveSessionRow(tr));
  tr.querySelector(".row-delete-btn").addEventListener("click", () => deleteSessionRow(tr));

  calculate();
  sessionsBody.appendChild(tr);
}

function getTutorRate(tutorUid) {
  const tutor = tutors.find((t) => (t.uid || t.id) === tutorUid);
  return Number(tutor?.hourlyRate || 0);
}

function getFilteredSessions() {
  let base = isAdmin() ? sessionReports : sessionReports.filter((r) => r.tutorUid === currentUser.uid);

  if (!isAdmin()) return base;

  const from = document.getElementById("filterSessionFrom").value;
  const to = document.getElementById("filterSessionTo").value;
  const course = document.getElementById("filterSessionCourse").value;
  const groupName = document.getElementById("filterSessionGroup").value;
  const tutorName = document.getElementById("filterSessionTutor").value;
  const task = document.getElementById("filterSessionTask").value;

  return base.filter((r) => {
    return (!from || r.date >= from)
      && (!to || r.date <= to)
      && (!course || r.course === course)
      && (!groupName || r.groupName === groupName)
      && (!tutorName || r.tutor === tutorName)
      && (!task || r.taskStatus === task);
  });
}

async function saveSessionRow(row) {
  const groupId = row.querySelector(".report-group").value;
  const group = groups.find((g) => g.id === groupId);

  if (!group) {
    alert("Please choose a valid group.");
    return;
  }

  if (!isAdmin() && group.tutorUid !== currentUser.uid) {
    alert("You can only submit reports for your assigned groups.");
    return;
  }

  const tutorUid = isAdmin()
    ? row.querySelector(".report-tutor").value
    : currentUser.uid;

  const tutor = tutors.find((t) => (t.uid || t.id) === tutorUid);
  const duration = Number(row.querySelector(".report-duration").value || 0);
  const rate = isAdmin()
    ? Number(row.querySelector(".report-rate").value || 0)
    : Number(tutor?.hourlyRate || 0);

  const data = {
    date: row.querySelector(".report-date").value,
    sessionNumber: Number(row.querySelector(".report-session-number").value || 1),
    groupId,
    groupName: group.name,
    course: group.course,
    tutorUid,
    tutor: tutor?.name || currentUserProfile.name || currentUser.email,
    durationHours: duration,
    rate,
    pay: Number((duration * rate).toFixed(2)),
    studentsEvaluation: row.querySelector(".report-evaluation").value.trim(),
    taskStatus: row.querySelector(".report-task-status").value,
    notes: row.querySelector(".report-notes").value.trim(),
    updatedAt: serverTimestamp()
  };

  if (!data.date || !data.groupId || !data.tutorUid) {
    alert("Date, group, and tutor are required.");
    return;
  }

  if (row.dataset.id) {
    await setDoc(doc(db, "sessionReports", row.dataset.id), data, { merge: true });
  } else {
    await addDoc(collection(db, "sessionReports"), { ...data, createdAt: serverTimestamp() });
  }
}

async function deleteSessionRow(row) {
  if (!row.dataset.id) {
    row.remove();
    return;
  }

  if (!confirm("Delete this session report?")) return;
  await deleteDoc(doc(db, "sessionReports", row.dataset.id));
}

function updateSessionSummary() {
  if (!isAdmin()) return;
  const filtered = getFilteredSessions();
  document.getElementById("sessionCount").textContent = filtered.length;
  document.getElementById("sessionHours").textContent = money(filtered.reduce((sum, r) => sum + Number(r.durationHours || 0), 0));
  document.getElementById("sessionPay").textContent = money(filtered.reduce((sum, r) => sum + Number(r.pay || 0), 0));
  document.getElementById("sessionStudents").textContent = filtered.reduce((sum, r) => sum + (r.studentsEvaluation || "").split("\n").filter(Boolean).length, 0);
}

/* Payroll */
function renderPayroll() {
  if (!isAdmin()) return;

  const from = document.getElementById("payrollFrom").value;
  const to = document.getElementById("payrollTo").value;
  const tutorFilter = document.getElementById("payrollTutor").value;

  const map = new Map();

  sessionReports.forEach((r) => {
    if (from && r.date < from) return;
    if (to && r.date > to) return;
    if (tutorFilter && r.tutor !== tutorFilter) return;

    if (!map.has(r.tutor)) {
      map.set(r.tutor, { tutor: r.tutor, sessions: 0, hours: 0, pay: 0 });
    }

    const item = map.get(r.tutor);
    item.sessions += 1;
    item.hours += Number(r.durationHours || 0);
    item.pay += Number(r.pay || 0);
  });

  const payrollBody = document.getElementById("payrollBody");
  payrollBody.innerHTML = "";

  Array.from(map.values()).forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeText(item.tutor)}</td>
      <td>${item.sessions}</td>
      <td>${money(item.hours)}</td>
      <td>${money(item.pay)}</td>
    `;
    payrollBody.appendChild(tr);
  });
}

/* Export */
function exportTableToExcel(filename, headers, rows) {
  const htmlTable = `
    <html><head><meta charset="UTF-8" /></head><body>
      <table border="1">
        <tr>${headers.map((h) => `<th>${escapeText(h)}</th>`).join("")}</tr>
        ${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeText(cell).replaceAll("\n", "<br>")}</td>`).join("")}</tr>`).join("")}
      </table>
    </body></html>
  `;

  const blob = new Blob([htmlTable], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function exportGroups() {
  if (!isAdmin()) return;
  const rows = getFilteredGroups().map((g) => [
    g.name, g.course, g.day, g.time, g.duration, g.subscription, g.payment,
    g.studentsCount, g.studentsNames, g.isPrivate ? "Yes" : "No", g.tutor, g.notes
  ]);

  exportTableToExcel("maverick-groups-bookings.xls", [
    "Group Name", "Course", "Day", "Time", "Duration", "Subscription", "Payment",
    "Students Count", "Students Names", "Private", "Tutor", "Notes"
  ], rows);
}

function exportSessions() {
  if (!isAdmin()) return;
  const rows = getFilteredSessions().map((r) => [
    r.date, r.sessionNumber, r.groupName, r.course, r.tutor, r.durationHours,
    r.rate, r.pay, r.studentsEvaluation, r.taskStatus, r.notes
  ]);

  exportTableToExcel("maverick-session-reports-payroll.xls", [
    "Date", "Session No.", "Group", "Course", "Tutor", "Duration Hours", "Rate",
    "Pay", "Students Evaluation", "Task Status", "Notes"
  ], rows);
}

function exportPayroll() {
  if (!isAdmin()) return;
  const rows = Array.from(document.querySelectorAll("#payrollBody tr")).map((tr) =>
    Array.from(tr.children).map((td) => td.textContent)
  );

  exportTableToExcel("maverick-payroll-summary.xls", [
    "Tutor", "Sessions Count", "Total Hours", "Total Pay"
  ], rows);
}

/* Buttons */
document.getElementById("saveRoadmapBtn").addEventListener("click", saveRoadmap);
document.getElementById("resetRoadmapBtn").addEventListener("click", resetRoadmap);

document.getElementById("addTutorBtn").addEventListener("click", () => createTutorRow({ specialization: "All Specializations", hourlyRate: 0 }));

document.getElementById("addGroupBtn").addEventListener("click", () => createGroupRow({ course: courses[0], day: "Friday", duration: "1 hour", subscription: "Free Session", payment: "Not Paid" }));
document.getElementById("exportGroupsBtn").addEventListener("click", exportGroups);

document.getElementById("addSessionBtn").addEventListener("click", () => createSessionRow({ date: today(), sessionNumber: 1, durationHours: 1, taskStatus: "Some Done" }));
document.getElementById("exportSessionsBtn").addEventListener("click", exportSessions);

document.getElementById("applyPayrollBtn").addEventListener("click", renderPayroll);
document.getElementById("exportPayrollBtn").addEventListener("click", exportPayroll);

[
  "filterGroupCourse", "filterGroupSubscription", "filterGroupPayment", "filterGroupTutor", "filterGroupSearch"
].forEach((id) => document.getElementById(id).addEventListener("input", renderGroups));

document.getElementById("resetGroupFiltersBtn").addEventListener("click", () => {
  document.getElementById("filterGroupCourse").value = "";
  document.getElementById("filterGroupSubscription").value = "";
  document.getElementById("filterGroupPayment").value = "";
  document.getElementById("filterGroupTutor").value = "";
  document.getElementById("filterGroupSearch").value = "";
  renderGroups();
});

[
  "filterSessionFrom", "filterSessionTo", "filterSessionCourse", "filterSessionGroup", "filterSessionTutor", "filterSessionTask"
].forEach((id) => document.getElementById(id).addEventListener("input", renderSessions));

document.getElementById("resetSessionFiltersBtn").addEventListener("click", () => {
  document.getElementById("filterSessionFrom").value = "";
  document.getElementById("filterSessionTo").value = "";
  document.getElementById("filterSessionCourse").value = "";
  document.getElementById("filterSessionGroup").value = "";
  document.getElementById("filterSessionTutor").value = "";
  document.getElementById("filterSessionTask").value = "";
  renderSessions();
});

/* Start */
fillStaticDropdowns();
createRoadmap();
initFirebase();
