/* ==========================================================
   HanyuNote — JavaScript xử lý dữ liệu, bài tập & âm thanh
   ========================================================== */

const STORAGE_KEY = "hanyunote_words_v1";
const VOICE_PREF_KEY = "hanyunote_voice_uri_v1";
const SPEED_PREF_KEY = "hanyunote_voice_speed_v1";
const ACTIVITY_KEY = "hanyunote_activity_v1";
const PROFILES_META_KEY = "hanyunote_profiles_v1";
const SRS_INTERVAL_DAYS = [1, 3, 7, 14, 30];
const DAY_MS = 24 * 60 * 60 * 1000;

// Bộ từ mẫu ban đầu để người mới có thể thử ngay Flashcard, Viết đáp án, Matching & Nghe
const STARTER_WORDS = [
  {
    id: "w1",
    hanzi: "你好",
    pinyin: "nǐ hǎo",
    meaning: "Xin chào",
    topic: "Giao tiếp",
    exampleZh: "你好，很高兴认识你！",
    exampleVi: "Xin chào, rất vui được làm quen với bạn!",
    status: "learned",
    createdAt: Date.now() - 8000,
  },
  {
    id: "w2",
    hanzi: "谢谢",
    pinyin: "xièxie",
    meaning: "Cảm ơn",
    topic: "Giao tiếp",
    exampleZh: "非常谢谢你的帮助。",
    exampleVi: "Vô cùng cảm ơn sự giúp đỡ của bạn.",
    status: "mastered",
    createdAt: Date.now() - 7000,
  },
  {
    id: "w3",
    hanzi: "对不起",
    pinyin: "duìbuqǐ",
    meaning: "Xin lỗi",
    topic: "Giao tiếp",
    exampleZh: "对不起，我来晚了。",
    exampleVi: "Xin lỗi, tôi đến muộn rồi.",
    status: "learned",
    createdAt: Date.now() - 6000,
  },
  {
    id: "w4",
    hanzi: "学习",
    pinyin: "xuéxí",
    meaning: "Học tập",
    topic: "Đời sống",
    exampleZh: "我每天都学习中文。",
    exampleVi: "Mỗi ngày tôi đều học tiếng Trung.",
    status: "unlearned",
    createdAt: Date.now() - 5000,
  },
  {
    id: "w5",
    hanzi: "喝茶",
    pinyin: "hē chá",
    meaning: "Uống trà",
    topic: "Ăn uống",
    exampleZh: "你喜欢喝茶还是喝咖啡？",
    exampleVi: "Bạn thích uống trà hay uống cà phê?",
    status: "unlearned",
    createdAt: Date.now() - 4000,
  },
  {
    id: "w6",
    hanzi: "好吃",
    pinyin: "hǎochī",
    meaning: "Ngon (đồ ăn)",
    topic: "Ăn uống",
    exampleZh: "这个菜非常好吃！",
    exampleVi: "Món ăn này rất ngon!",
    status: "unlearned",
    createdAt: Date.now() - 3000,
  },
  {
    id: "w7",
    hanzi: "多少钱",
    pinyin: "duōshao qián",
    meaning: "Bao nhiêu tiền",
    topic: "Du lịch",
    exampleZh: "请问，这杯奶茶多少钱？",
    exampleVi: "Xin hỏi, ly trà sữa này bao nhiêu tiền?",
    status: "unlearned",
    createdAt: Date.now() - 2000,
  },
  {
    id: "w8",
    hanzi: "明天见",
    pinyin: "míngtiān jiàn",
    meaning: "Hẹn gặp ngày mai",
    topic: "Giao tiếp",
    exampleZh: "时间不早了，我们明天见！",
    exampleVi: "Không còn sớm nữa, hẹn gặp lại ngày mai nhé!",
    status: "unlearned",
    createdAt: Date.now() - 1000,
  },
];

const STATUS_LABELS = {
  unlearned: "⬜ Chưa học",
  learned: "📘 Đã học",
  mastered: "✅ Đã thuộc",
};

// Trạng thái ứng dụng (App State)
let profilesMeta = loadProfilesMeta();
let words = loadWords();
let activityData = loadActivity();
let activeTab = "vocab";
let lastPracticeTab = "typing";
let speechVoice = null;

// Trạng thái Lộ trình HSK 3.0, Scope bài học & SRS
let selectedLessonId = null;
let activeLessonScopeId = null;
let srsQueue = [];
let srsCurrentWord = null;
let formSuggestIndex = 0;
let formSuggestLastHanzi = "";
let dialogueStopFlag = false;

// Trạng thái Flashcard
let fcDeck = [];
let fcIndex = 0;

// Trạng thái Luyện viết (Typing)
let typingState = {
  queue: [],
  currentWord: null,
  checked: false,
  score: 0,
  totalAnswered: 0,
};

// Trạng thái Matching
let matchState = {
  selectedLeft: null,
  selectedRight: null,
  matchedIds: new Set(),
  totalPairs: 0,
  mistakes: 0,
  seconds: 0,
  timerId: null,
  locked: false,
};

// Trạng thái Quiz
let quizState = {
  currentWord: null,
  answered: false,
  score: 0,
  totalAnswered: 0,
};

// ---------- Quản lý Hồ sơ người học (Multi-Profile) ----------
function loadProfilesMeta() {
  const fallback = { activeId: "default", list: [{ id: "default", name: "Hồ sơ mặc định" }] };
  try {
    const raw = localStorage.getItem(PROFILES_META_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.list) || parsed.list.length === 0) return fallback;
    const validActive = parsed.list.some((p) => p.id === parsed.activeId)
      ? parsed.activeId
      : parsed.list[0].id;
    return { activeId: validActive, list: parsed.list };
  } catch {
    return fallback;
  }
}

function saveProfilesMeta() {
  localStorage.setItem(PROFILES_META_KEY, JSON.stringify(profilesMeta));
}

function getActiveProfile() {
  return profilesMeta.list.find((p) => p.id === profilesMeta.activeId) || profilesMeta.list[0];
}

function getWordsStorageKey(profileId = profilesMeta.activeId) {
  return profileId === "default" ? STORAGE_KEY : `${STORAGE_KEY}_${profileId}`;
}

function getActivityStorageKey(profileId = profilesMeta.activeId) {
  return profileId === "default" ? ACTIVITY_KEY : `${ACTIVITY_KEY}_${profileId}`;
}

function renderProfileSelector() {
  const select = document.getElementById("profile-select");
  const delBtn = document.getElementById("btn-profile-delete");
  if (!select) return;

  select.innerHTML = profilesMeta.list
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
    .join("");
  select.value = profilesMeta.activeId;

  if (delBtn) {
    delBtn.disabled = profilesMeta.list.length <= 1;
    delBtn.style.opacity = profilesMeta.list.length <= 1 ? "0.4" : "1";
  }
}

function reloadActiveProfileState() {
  stopMatchTimer();
  dialogueStopFlag = true;
  selectedLessonId = null;
  activeLessonScopeId = null;
  srsQueue = [];
  srsCurrentWord = null;
  document.getElementById("srs-review-box")?.classList.add("hidden");

  words = loadWords();
  activityData = loadActivity();

  renderProfileSelector();
  updateStats();
  updateStreakUI();
  populateTopicFilter();
  resetWordForm();
  updateLessonScopeBanner();
  switchTab(activeTab);
}

function switchProfile(profileId) {
  if (!profilesMeta.list.some((p) => p.id === profileId)) return;
  profilesMeta.activeId = profileId;
  saveProfilesMeta();
  reloadActiveProfileState();
  showToast(`Đã chuyển sang: ${getActiveProfile().name} 👤`);
}

function createNewProfile() {
  const name = prompt("Nhập tên hồ sơ người học mới (ví dụ: Minh, Lan, HSK 3.0...):");
  if (!name || !name.trim()) return;
  const newId = "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5);
  profilesMeta.list.push({ id: newId, name: name.trim() });
  profilesMeta.activeId = newId;
  saveProfilesMeta();

  // Khởi tạo hồ sơ mới hoàn toàn trống (0 từ) để người mới tự học từ đầu
  localStorage.setItem(getWordsStorageKey(newId), "[]");
  localStorage.setItem(getActivityStorageKey(newId), JSON.stringify({ goal: 10, history: {} }));

  reloadActiveProfileState();
  showToast(`Đã tạo hồ sơ "${name.trim()}" (0 từ) 👤`);
}

function renameCurrentProfile() {
  const current = getActiveProfile();
  const nextName = prompt("Đổi tên hồ sơ:", current.name);
  if (!nextName || !nextName.trim()) return;
  current.name = nextName.trim();
  saveProfilesMeta();
  renderProfileSelector();
  showToast(`Đã đổi tên thành "${current.name}" ✏️`);
}

function deleteCurrentProfile() {
  if (profilesMeta.list.length <= 1) {
    showToast("Cần giữ lại ít nhất 1 hồ sơ.");
    return;
  }
  const current = getActiveProfile();
  if (!confirm(`Bạn có chắc muốn XÓA vĩnh viễn hồ sơ "${current.name}" cùng toàn bộ từ vựng của hồ sơ này?`)) {
    return;
  }

  localStorage.removeItem(getWordsStorageKey(current.id));
  localStorage.removeItem(getActivityStorageKey(current.id));
  profilesMeta.list = profilesMeta.list.filter((p) => p.id !== current.id);
  profilesMeta.activeId = profilesMeta.list[0].id;
  saveProfilesMeta();
  reloadActiveProfileState();
  showToast(`Đã xóa hồ sơ "${current.name}".`);
}

function resetProgressOnly() {
  const profileName = getActiveProfile().name;
  if (
    !confirm(
      `Reset tiến độ của "${profileName}"?\n\n- Giữ nguyên toàn bộ ${words.length} từ vựng\n- Đưa tất cả về trạng thái "Chưa học"\n- Đặt lại chuỗi ngày học và lịch ôn SRS về 0`
    )
  ) {
    return;
  }

  words.forEach((w) => {
    w.status = "unlearned";
    w.srsLevel = 0;
    w.nextReviewAt = null;
  });
  activityData.history = {};
  saveActivity();
  saveWords();
  reloadActiveProfileState();
  showToast("Đã reset toàn bộ tiến độ về Chưa học 🔄");
}

function resetClearAllWords() {
  const profileName = getActiveProfile().name;
  if (
    !confirm(
      `XÓA SẠCH toàn bộ kho từ của "${profileName}" về 0 từ?\n\n(Mẹo: Bạn có thể bấm "⬇️ Xuất JSON" trước để sao lưu nếu cần!)`
    )
  ) {
    return;
  }

  words = [];
  activityData.history = {};
  saveActivity();
  saveWords();
  reloadActiveProfileState();
  showToast("Đã xóa sạch kho từ về 0 từ 🗑️");
}

// ---------- Tiện ích chung ----------
function normalizeStatus(item) {
  if (item && ["unlearned", "learned", "mastered"].includes(item.status)) {
    return item.status;
  }
  // Tương thích dữ liệu cũ chỉ có mastered: true/false
  return item && item.mastered ? "mastered" : "unlearned";
}

function loadWords() {
  const key = getWordsStorageKey();
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      if (profilesMeta.activeId === "default") {
        localStorage.setItem(key, JSON.stringify(STARTER_WORDS));
        return STARTER_WORDS.map((item) => ({
          ...item,
          srsLevel: item.status === "mastered" ? 3 : item.status === "learned" ? 1 : 0,
          nextReviewAt:
            item.status === "learned"
              ? Date.now() - 1000
              : item.status === "mastered"
              ? Date.now() + 7 * DAY_MS
              : null,
        }));
      }
      localStorage.setItem(key, "[]");
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const status = normalizeStatus(item);
      return {
        ...item,
        status,
        srsLevel: typeof item.srsLevel === "number" ? item.srsLevel : status === "mastered" ? 3 : status === "learned" ? 1 : 0,
        nextReviewAt:
          typeof item.nextReviewAt === "number"
            ? item.nextReviewAt
            : status === "learned"
            ? Date.now() - 1000
            : status === "mastered"
            ? Date.now() + 7 * DAY_MS
            : null,
      };
    });
  } catch {
    return [];
  }
}

function getTodayKey(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * DAY_MS);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function loadActivity() {
  try {
    const raw = localStorage.getItem(getActivityStorageKey());
    if (!raw) return { goal: 10, history: {} };
    const parsed = JSON.parse(raw);
    return {
      goal: Number(parsed.goal) || 10,
      history: parsed.history && typeof parsed.history === "object" ? parsed.history : {},
    };
  } catch {
    return { goal: 10, history: {} };
  }
}

function saveActivity() {
  localStorage.setItem(getActivityStorageKey(), JSON.stringify(activityData));
  updateStreakUI();
}

function recordStudyActivity(amount = 1) {
  const today = getTodayKey(0);
  activityData.history[today] = (activityData.history[today] || 0) + amount;
  saveActivity();
}

function calculateStreak() {
  const today = getTodayKey(0);
  const yesterday = getTodayKey(-1);
  let startOffset = 0;

  if ((activityData.history[today] || 0) > 0) {
    startOffset = 0;
  } else if ((activityData.history[yesterday] || 0) > 0) {
    startOffset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  for (let i = startOffset; i > -3650; i--) {
    const key = getTodayKey(i);
    if ((activityData.history[key] || 0) > 0) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function updateStreakUI() {
  const streak = calculateStreak();
  const todayCount = activityData.history[getTodayKey(0)] || 0;
  const goal = activityData.goal || 10;
  const pct = Math.min(100, Math.round((todayCount / goal) * 100));

  const headerStreak = document.getElementById("stat-streak");
  if (headerStreak) headerStreak.textContent = String(streak);
  const mobileStreak = document.getElementById("mobile-streak-mini");
  if (mobileStreak) mobileStreak.textContent = String(streak);

  const streakDays = document.getElementById("streak-days");
  if (streakDays) streakDays.textContent = String(streak);

  const todayCountEl = document.getElementById("today-count");
  if (todayCountEl) todayCountEl.textContent = String(todayCount);

  const goalSelect = document.getElementById("today-goal-select");
  if (goalSelect) goalSelect.value = String(goal);

  const bar = document.getElementById("today-progress-fill");
  if (bar) {
    bar.style.width = `${pct}%`;
    bar.classList.toggle("fill-done", todayCount >= goal);
  }

  const msg = document.getElementById("today-goal-msg");
  if (msg) {
    if (todayCount >= goal) {
      msg.textContent = `🎉 Tuyệt vời! Bạn đã đạt mục tiêu ${goal} từ hôm nay!`;
    } else if (todayCount > 0) {
      msg.textContent = `Cố lên! Còn ${goal - todayCount} từ nữa là hoàn thành mục tiêu hôm nay.`;
    } else {
      msg.textContent = "Hãy học hoặc ôn tập để thắp sáng chuỗi ngày hôm nay!";
    }
  }
}

function setWordStatusWithSrs(word, newStatus, countActivity = true) {
  const prev = word.status;
  word.status = newStatus;
  if (newStatus === "unlearned") {
    word.srsLevel = 0;
    word.nextReviewAt = null;
  } else if (newStatus === "learned") {
    if (!word.srsLevel || word.srsLevel < 1) word.srsLevel = 1;
    if (!word.nextReviewAt || prev === "unlearned") {
      word.nextReviewAt = Date.now() + SRS_INTERVAL_DAYS[0] * DAY_MS;
    }
  } else if (newStatus === "mastered") {
    if (!word.srsLevel || word.srsLevel < 3) word.srsLevel = 3;
    word.nextReviewAt = Date.now() + SRS_INTERVAL_DAYS[Math.min(word.srsLevel - 1, 4)] * DAY_MS;
  }
  saveWords();
  if (countActivity && (newStatus === "learned" || newStatus === "mastered")) {
    recordStudyActivity(1);
  }
}

function saveWords() {
  localStorage.setItem(getWordsStorageKey(), JSON.stringify(words));
  updateStats();
  populateTopicFilter();
  if (activeTab === "roadmap") {
    renderRoadmapView();
  }
}

function generateId() {
  return "w_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2500);
}

// ---------- 1. ÂM THANH TIẾNG TRUNG (Web Speech API - Tối ưu tốc độ & chống mất tiếng) ----------
let chineseVoices = [];
let currentUtterance = null;
let speakDelayTimer = null;
let speakWatchdogTimer = null;

function isChineseVoice(v) {
  const lang = (v.lang || "").toLowerCase();
  const name = (v.name || "").toLowerCase();
  return (
    lang.startsWith("zh") ||
    name.includes("chinese") ||
    name.includes("mandarin") ||
    name.includes("普通话") ||
    name.includes("中文")
  );
}

function getVoicePriority(v) {
  const lang = (v.lang || "").toLowerCase();
  const isMainland = lang === "zh-cn" || lang === "zh_cn" || lang.startsWith("zh-cn");
  const isLocal = Boolean(v.localService);

  // Ưu tiên cao nhất: giọng cài sẵn trên máy (localService = true) -> phát ngay lập tức, không trễ, không mất tiếng
  if (isLocal && isMainland) return 0;
  if (isLocal) return 1;
  if (isMainland) return 2;
  return 3;
}

function refreshChineseVoices() {
  if (!("speechSynthesis" in window)) return;
  const allVoices = window.speechSynthesis.getVoices() || [];
  const filtered = allVoices.filter(isChineseVoice).sort((a, b) => getVoicePriority(a) - getVoicePriority(b));

  if (filtered.length === 0) return;
  chineseVoices = filtered;

  const select = document.getElementById("voice-select");
  const savedUri = localStorage.getItem(VOICE_PREF_KEY) || "";

  if (select) {
    select.innerHTML = chineseVoices
      .map((v) => {
        const tag = v.localService ? "Nhanh - Máy" : "Online";
        const shortName = v.name.replace(/Microsoft |Google /g, "").trim();
        return `<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(shortName)} (${tag})</option>`;
      })
      .join("");

    const matchedSaved = chineseVoices.find((v) => v.voiceURI === savedUri);
    speechVoice = matchedSaved || chineseVoices[0];
    select.value = speechVoice.voiceURI;
  } else {
    speechVoice = chineseVoices[0];
  }
}

function initSpeech() {
  if (!("speechSynthesis" in window)) {
    document.getElementById("speech-warning").classList.remove("hidden");
    return;
  }

  // Khôi phục tốc độ đọc đã lưu
  const savedSpeed = localStorage.getItem(SPEED_PREF_KEY);
  const speedSelect = document.getElementById("voice-speed");
  if (savedSpeed && speedSelect) {
    const hasOpt = Array.from(speedSelect.options).some((o) => o.value === savedSpeed);
    if (hasOpt) speedSelect.value = savedSpeed;
  }

  refreshChineseVoices();
  window.speechSynthesis.onvoiceschanged = refreshChineseVoices;

  // Một số trình duyệt tải danh sách giọng trễ mà không bắn onvoiceschanged ngay
  setTimeout(refreshChineseVoices, 250);
  setTimeout(refreshChineseVoices, 1000);
}

function speakChinese(text, customRate = null, forceLocalFallback = false) {
  const cleanText = String(text || "").trim();
  if (!cleanText) return;
  if (!("speechSynthesis" in window)) {
    showToast("Trình duyệt không hỗ trợ đọc giọng nói.");
    return;
  }

  // Nếu danh sách giọng chưa sẵn sàng lúc tải trang thì thử nạp lại ngay
  if (chineseVoices.length === 0) {
    refreshChineseVoices();
  }

  const synth = window.speechSynthesis;
  clearTimeout(speakDelayTimer);
  clearTimeout(speakWatchdogTimer);

  const chosenVoice = forceLocalFallback
    ? chineseVoices.find((v) => v.localService) || speechVoice
    : speechVoice;

  const speedSelect = document.getElementById("voice-speed");
  const rate = customRate !== null ? customRate : parseFloat(speedSelect?.value || "1");

  const startSpeaking = () => {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = chosenVoice?.lang || "zh-CN";
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }
    utterance.rate = rate;
    utterance.volume = 1;

    // Giữ tham chiếu toàn cục để trình duyệt không thu hồi bộ nhớ (GC) làm mất tiếng giữa chừng
    currentUtterance = utterance;

    let started = false;
    utterance.onstart = () => {
      started = true;
      clearTimeout(speakWatchdogTimer);
    };
    utterance.onend = () => {
      clearTimeout(speakWatchdogTimer);
      if (currentUtterance === utterance) currentUtterance = null;
    };
    utterance.onerror = (event) => {
      clearTimeout(speakWatchdogTimer);
      if (currentUtterance === utterance) currentUtterance = null;
      // Bỏ qua lỗi "canceled"/"interrupted" khi người dùng bấm sang từ khác
      if (event.error === "canceled" || event.error === "interrupted") return;

      // Nếu giọng Online bị lỗi mạng/rớt tiếng, tự động chuyển sang giọng máy nếu có
      if (!forceLocalFallback && chosenVoice && !chosenVoice.localService) {
        const localVoice = chineseVoices.find((v) => v.localService);
        if (localVoice) {
          speakChinese(cleanText, customRate, true);
        }
      }
    };

    // Sửa lỗi Chrome hay bị treo ở trạng thái paused
    if (synth.paused) {
      synth.resume();
    }
    synth.speak(utterance);

    // Chống kẹt giọng Online: nếu sau 2.2 giây vẫn chưa phát tiếng -> tự chuyển sang giọng máy hoặc phát lại
    if (!forceLocalFallback && chosenVoice && !chosenVoice.localService) {
      speakWatchdogTimer = setTimeout(() => {
        if (!started && currentUtterance === utterance) {
          const localVoice = chineseVoices.find((v) => v.localService);
          if (localVoice) {
            speakChinese(cleanText, customRate, true);
          }
        }
      }, 2200);
    }
  };

  // Lỗi kinh điển của Chrome/Edge: gọi cancel() rồi speak() ngay lập tức cùng 1 nhịp sẽ bị nuốt mất tiếng.
  // Chỉ cancel khi thực sự đang phát/chờ và đợi 60ms trước khi phát câu mới.
  if (synth.speaking || synth.pending) {
    synth.cancel();
    speakDelayTimer = setTimeout(startSpeaking, 60);
  } else {
    startSpeaking();
  }
}

// ---------- 2. THỐNG KÊ & ĐIỀU HƯỚNG TAB ----------
function updateStats() {
  const total = words.length;
  const unlearned = words.filter((w) => w.status === "unlearned").length;
  const learned = words.filter((w) => w.status === "learned").length;
  const mastered = words.filter((w) => w.status === "mastered").length;

  document.getElementById("stat-total").textContent = total;
  const mobileTotal = document.getElementById("mobile-total-mini");
  if (mobileTotal) mobileTotal.textContent = String(total);
  document.getElementById("stat-unlearned").textContent = unlearned;
  document.getElementById("stat-learned").textContent = learned;
  document.getElementById("stat-mastered").textContent = mastered;
}

function setMobileFormExpanded(expanded) {
  const card = document.getElementById("vocab-form-card");
  const btn = document.getElementById("btn-toggle-mobile-form");
  if (!card || !btn) return;
  card.classList.toggle("mobile-collapsed", !expanded);
  btn.textContent = expanded ? "Thu gọn ▴" : "Mở rộng ▾";
  btn.setAttribute("aria-expanded", expanded ? "true" : "false");
}

function updateMobileNavigation(tabName) {
  const isPractice = ["typing", "matching", "quiz"].includes(tabName);
  if (isPractice) lastPracticeTab = tabName;

  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    const key = btn.dataset.mobileNav;
    const isActive = key === "practice" ? isPractice : key === tabName;
    btn.classList.toggle("active", isActive);
  });

  const switcher = document.getElementById("mobile-practice-switcher");
  if (switcher) {
    switcher.classList.toggle("hidden", !isPractice);
    switcher.querySelectorAll(".practice-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.tab === tabName);
    });
  }
}

function switchTab(tabName) {
  stopMatchTimer();
  activeTab = tabName;
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });
  updateMobileNavigation(tabName);

  // Khởi tạo / cập nhật bài tập mỗi khi chuyển sang tab tương ứng
  dialogueStopFlag = true;
  updateLessonScopeBanner();
  if (tabName === "vocab") renderVocabList();
  if (tabName === "roadmap") renderRoadmapView();
  if (tabName === "search") {
    renderDictionarySearch();
    // Chỉ tự focus ô tìm kiếm trên máy tính để không tự bật bàn phím ảo trên điện thoại
    if (window.innerWidth > 768) {
      setTimeout(() => document.getElementById("dict-search-input")?.focus(), 50);
    }
  }
  if (tabName === "flashcard") buildFlashcardDeck(false);
  if (tabName === "typing") nextTypingQuestion(true);
  if (tabName === "matching") startMatchingGame();
  if (tabName === "quiz") nextQuizQuestion();

  if (window.innerWidth <= 768) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

// ---------- ENGINE CÂU VÍ DỤ KẾT HỢP TỪ ĐÃ HỌC (i+1) ----------
function getHsk3Roadmap() {
  return typeof HSK3_ROADMAP !== "undefined" && Array.isArray(HSK3_ROADMAP) ? HSK3_ROADMAP : [];
}

function getLearnedWordsList() {
  return words
    .filter((w) => w.status === "learned" || w.status === "mastered")
    .filter((w) => w.hanzi && w.hanzi.trim())
    .sort((a, b) => b.hanzi.length - a.hanzi.length);
}

function collectSentencePool() {
  const seen = new Set();
  const pool = [];
  const pushItem = (zh, vi) => {
    const cleanZh = String(zh || "").trim();
    if (!cleanZh || seen.has(cleanZh)) return;
    seen.add(cleanZh);
    pool.push({ zh: cleanZh, vi: String(vi || "").trim() });
  };

  if (typeof HSK3_EXTRA_SENTENCES !== "undefined" && Array.isArray(HSK3_EXTRA_SENTENCES)) {
    HSK3_EXTRA_SENTENCES.forEach((s) => pushItem(s.zh, s.vi));
  }

  getHsk3Roadmap().forEach((lesson) => {
    lesson.words.forEach((w) => pushItem(w.exampleZh, w.exampleVi));
    lesson.grammar.forEach((g) => pushItem(g.exampleZh, g.exampleVi));
    lesson.dialogue.forEach((d) => pushItem(d.zh, d.vi));
  });

  if (typeof BUILTIN_DICTIONARY !== "undefined" && Array.isArray(BUILTIN_DICTIONARY)) {
    BUILTIN_DICTIONARY.forEach((d) => pushItem(d.exampleZh, d.exampleVi));
  }

  words.forEach((w) => pushItem(w.exampleZh, w.exampleVi));
  return pool;
}

function findMatchedLearnedWords(sentenceZh, targetHanzi, learnedList) {
  const matched = [];
  const seen = new Set();
  // Ẩn tạm targetHanzi để không đếm nhầm chính từ đang học là "từ đã học"
  const masked = sentenceZh.split(targetHanzi).join(" ");

  learnedList.forEach((lw) => {
    if (lw.hanzi === targetHanzi || seen.has(lw.hanzi)) return;
    if (masked.includes(lw.hanzi)) {
      seen.add(lw.hanzi);
      matched.push(lw);
    }
  });
  return matched;
}

function buildDynamicTemplateSentences(targetHanzi, targetMeaning, learnedList) {
  const meaningHint = targetMeaning ? ` (${targetMeaning})` : "";
  const learnedSet = new Set(learnedList.map((w) => w.hanzi));

  const templates = [
    {
      zh: `今天我学习了「${targetHanzi}」这个词。`,
      vi: `Hôm nay tôi đã học từ "${targetHanzi}"${meaningHint}.`,
      anchors: ["今天", "我", "学习"],
    },
    {
      zh: `请问，「${targetHanzi}」是什么意思？`,
      vi: `Xin hỏi, "${targetHanzi}"${meaningHint} có nghĩa là gì?`,
      anchors: ["请问", "什么", "意思"],
    },
    {
      zh: `我和朋友一起记住了「${targetHanzi}」。`,
      vi: `Tôi và bạn cùng nhau ghi nhớ từ "${targetHanzi}"${meaningHint}.`,
      anchors: ["我", "和", "朋友", "一起", "记住"],
    },
    {
      zh: `每天学习中文，我觉得「${targetHanzi}」很有用！`,
      vi: `Mỗi ngày học tiếng Trung, tôi thấy từ "${targetHanzi}"${meaningHint} rất hữu ích!`,
      anchors: ["每天", "学习", "中文", "我", "觉得"],
    },
    {
      zh: `老师，谢谢你教我「${targetHanzi}」！`,
      vi: `Thầy/cô ơi, cảm ơn thầy/cô đã dạy em từ "${targetHanzi}"${meaningHint}!`,
      anchors: ["老师", "谢谢", "你", "我"],
    },
  ];

  return templates
    .map((t) => {
      const matched = findMatchedLearnedWords(t.zh, targetHanzi, learnedList);
      const anchorHits = t.anchors.filter((a) => learnedSet.has(a)).length;
      return { zh: t.zh, vi: t.vi, matched, score: matched.length * 3 + anchorHits };
    })
    .sort((a, b) => b.score - a.score);
}

function getSmartExamplesForWord(targetHanzi, targetMeaning = "", fallbackZh = "", fallbackVi = "") {
  const cleanTarget = String(targetHanzi || "").trim();
  if (!cleanTarget) return [];

  const learnedList = getLearnedWordsList();
  const pool = collectSentencePool();

  const scored = [];
  pool.forEach((s) => {
    if (!s.zh.includes(cleanTarget)) return;
    const matched = findMatchedLearnedWords(s.zh, cleanTarget, learnedList);
    // Ưu tiên câu chứa nhiều từ đã học nhất, độ dài vừa phải
    const lengthPenalty = s.zh.length > 34 ? -1 : 0;
    scored.push({
      zh: s.zh,
      vi: s.vi,
      matched,
      score: matched.length * 10 + lengthPenalty,
    });
  });

  if (fallbackZh && !scored.some((s) => s.zh === fallbackZh)) {
    const matched = findMatchedLearnedWords(fallbackZh, cleanTarget, learnedList);
    scored.push({ zh: fallbackZh, vi: fallbackVi, matched, score: matched.length * 10 - 1 });
  }

  scored.sort((a, b) => b.score - a.score);

  // Nếu chưa có câu nào kết hợp được từ đã học (hoặc từ hoàn toàn mới người dùng tự nhập), bổ sung câu mẫu động
  if (scored.length === 0 || (scored[0].matched.length === 0 && learnedList.length > 0)) {
    const dynamic = buildDynamicTemplateSentences(cleanTarget, targetMeaning, learnedList);
    dynamic.forEach((d) => {
      if (!scored.some((s) => s.zh === d.zh)) {
        scored.push(d);
      }
    });
    scored.sort((a, b) => b.score - a.score);
  }

  return scored;
}

function highlightChineseSentence(sentenceZh, targetHanzi, learnedList) {
  const tokens = [];
  if (targetHanzi) {
    tokens.push({ text: targetHanzi, type: "target" });
  }
  learnedList.forEach((lw) => {
    if (lw.hanzi && lw.hanzi !== targetHanzi) {
      tokens.push({
        text: lw.hanzi,
        type: "learned",
        tip: `Đã học: ${lw.pinyin ? lw.pinyin + " — " : ""}${lw.meaning}`,
      });
    }
  });
  tokens.sort((a, b) => b.text.length - a.text.length);

  let html = "";
  let i = 0;
  while (i < sentenceZh.length) {
    let matchedToken = null;
    for (const tk of tokens) {
      if (sentenceZh.startsWith(tk.text, i)) {
        matchedToken = tk;
        break;
      }
    }
    if (matchedToken) {
      if (matchedToken.type === "target") {
        html += `<span class="hl-target">${escapeHtml(matchedToken.text)}</span>`;
      } else {
        html += `<span class="hl-learned" title="${escapeHtml(matchedToken.tip)}">${escapeHtml(matchedToken.text)}</span>`;
      }
      i += matchedToken.text.length;
    } else {
      html += escapeHtml(sentenceZh[i]);
      i++;
    }
  }
  return html;
}

function renderSmartExampleHtml(targetHanzi, targetMeaning, fallbackZh, fallbackVi, actionAttr = "data-smart-speak") {
  const learnedList = getLearnedWordsList();
  const candidates = getSmartExamplesForWord(targetHanzi, targetMeaning, fallbackZh, fallbackVi);
  if (candidates.length === 0) return "";

  const best = candidates[0];
  const highlighted = highlightChineseSentence(best.zh, targetHanzi, learnedList);
  const usedTags =
    best.matched.length > 0
      ? `✨ Kết hợp ${best.matched.length} từ bạn đã học: <strong>${best.matched
          .slice(0, 5)
          .map((m) => escapeHtml(m.hanzi))
          .join(", ")}</strong>`
      : "💬 Câu ví dụ mẫu (hãy đánh dấu Đã học thêm nhiều từ để câu tự động kết hợp!)";

  return `
    <div class="smart-example-box">
      <div class="smart-example-tag">
        <span>${usedTags}</span>
        <button type="button" class="mini-btn audio" ${actionAttr}="${escapeHtml(best.zh)}" title="Nghe câu ví dụ">🗣️ Nghe câu</button>
      </div>
      <div class="word-example-zh">${highlighted}</div>
      ${best.vi ? `<div class="word-example-vi">${escapeHtml(best.vi)}</div>` : ""}
    </div>
  `;
}

// ---------- SCOPE BÀI HỌC HSK 3.0 ----------
function getActiveLessonScope() {
  if (!activeLessonScopeId) return null;
  return getHsk3Roadmap().find((l) => l.id === activeLessonScopeId) || null;
}

function getScopedWords() {
  const lesson = getActiveLessonScope();
  if (!lesson) return words;
  const lessonHanziSet = new Set(lesson.words.map((w) => w.hanzi.trim()));
  return words.filter((w) => lessonHanziSet.has(w.hanzi.trim()));
}

function updateLessonScopeBanner() {
  const banner = document.getElementById("lesson-scope-banner");
  const lesson = getActiveLessonScope();
  const isExerciseTab = ["flashcard", "typing", "matching", "quiz"].includes(activeTab);

  if (lesson && isExerciseTab) {
    banner.classList.remove("hidden");
    document.getElementById("lesson-scope-name").textContent = lesson.title;
  } else {
    banner.classList.add("hidden");
  }
}

// ---------- TÌM KIẾM THÔNG MINH (KHÔNG CẦN DẤU PINYIN / TIẾNG VIỆT) ----------
function stripAllDiacritics(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function matchesSearchQuery(item, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return true;

  const qNoAccent = stripAllDiacritics(q);
  const qCompact = qNoAccent.replace(/\s+/g, "");

  const hanzi = (item.hanzi || "").toLowerCase();
  const pinyin = (item.pinyin || "").toLowerCase();
  const pinyinNoAccent = stripAllDiacritics(pinyin);
  const pinyinCompact = pinyinNoAccent.replace(/\s+/g, "");
  const meaning = (item.meaning || "").toLowerCase();
  const meaningNoAccent = stripAllDiacritics(meaning);
  const topic = stripAllDiacritics(item.topic || "");
  const exZh = (item.exampleZh || "").toLowerCase();
  const exViNoAccent = stripAllDiacritics(item.exampleVi || "");

  return (
    hanzi.includes(q) ||
    pinyin.includes(q) ||
    pinyinNoAccent.includes(qNoAccent) ||
    (qCompact.length >= 2 && pinyinCompact.includes(qCompact)) ||
    meaning.includes(q) ||
    meaningNoAccent.includes(qNoAccent) ||
    topic.includes(qNoAccent) ||
    exZh.includes(q) ||
    exViNoAccent.includes(qNoAccent)
  );
}

// ---------- 3. TAB KHO TỪ VỰNG (CRUD + TÌM KIẾM + SAO LƯU) ----------
function populateTopicFilter() {
  const select = document.getElementById("filter-topic");
  const current = select.value;
  const topics = [...new Set(words.map((w) => w.topic).filter(Boolean))].sort();

  select.innerHTML =
    '<option value="all">Tất cả chủ đề</option>' +
    topics.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");

  if (topics.includes(current)) {
    select.value = current;
  }
}

function renderVocabList() {
  const grid = document.getElementById("vocab-grid");
  const query = document.getElementById("search-input").value.trim().toLowerCase();
  const topicFilter = document.getElementById("filter-topic").value;
  const statusFilter = document.getElementById("filter-status").value;

  const filtered = words.filter((w) => {
    const matchTopic = topicFilter === "all" || w.topic === topicFilter;
    const matchStatus = statusFilter === "all" || w.status === statusFilter;

    if (!matchTopic || !matchStatus) return false;
    return matchesSearchQuery(w, query);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="card empty-state" style="grid-column: 1 / -1;">
        <p>Không tìm thấy từ vựng nào phù hợp. Hãy thêm từ mới ở khung bên trái nhé!</p>
      </div>
    `;
    return;
  }

  const learnedList = getLearnedWordsList();

  grid.innerHTML = filtered
    .map((w) => {
      const smartExHtml = renderSmartExampleHtml(w.hanzi, w.meaning, w.exampleZh, w.exampleVi, "data-vocab-smart-speak");
      const customExampleBlock = w.exampleZh
        ? `
        <div class="word-example">
          <div class="word-example-row">
            <span class="word-example-zh">${highlightChineseSentence(w.exampleZh, w.hanzi, learnedList)}</span>
            <button type="button" class="mini-btn audio" data-action="speak-example" title="Nghe câu ví dụ">🗣️</button>
          </div>
          ${w.exampleVi ? `<div class="word-example-vi">${escapeHtml(w.exampleVi)}</div>` : ""}
        </div>
      `
        : smartExHtml;

      // Nếu từ đang Chưa học và có câu gợi ý kết hợp từ đã học KHÁC với câu gốc -> hiển thị thêm hộp gợi ý
      const bestSmart = getSmartExamplesForWord(w.hanzi, w.meaning, w.exampleZh, w.exampleVi)[0];
      const extraSmartBlock =
        w.exampleZh &&
        w.status === "unlearned" &&
        bestSmart &&
        bestSmart.matched.length > 0 &&
        bestSmart.zh !== w.exampleZh
          ? smartExHtml
          : "";

      return `
    <article class="word-card status-${escapeHtml(w.status)}" data-id="${escapeHtml(w.id)}">
      <div class="word-card-top">
        <div>
          <div class="word-hanzi">${escapeHtml(w.hanzi)}</div>
          ${w.pinyin ? `<div class="word-pinyin">${escapeHtml(w.pinyin)}</div>` : ""}
        </div>
        ${w.topic ? `<span class="topic-badge">${escapeHtml(w.topic)}</span>` : ""}
      </div>

      <div class="word-meaning">${escapeHtml(w.meaning)}</div>

      ${customExampleBlock}
      ${extraSmartBlock}

      <div class="status-switch-row" aria-label="Đánh dấu trạng thái học">
        <button type="button" class="mini-btn ${w.status === "unlearned" ? "unlearned-on" : ""}" data-action="set-status" data-status="unlearned">
          ⬜ Chưa học
        </button>
        <button type="button" class="mini-btn ${w.status === "learned" ? "learned-on" : ""}" data-action="set-status" data-status="learned">
          📘 Đã học
        </button>
        <button type="button" class="mini-btn ${w.status === "mastered" ? "mastered-on" : ""}" data-action="set-status" data-status="mastered">
          ✅ Đã thuộc
        </button>
      </div>

      <div class="word-actions">
        <div class="word-audio-btns">
          <button type="button" class="mini-btn audio" data-action="speak" title="Nghe phát âm">🔊 Nghe</button>
          <button type="button" class="mini-btn audio" data-action="speak-slow" title="Nghe chậm">🐢 Chậm</button>
        </div>
        <div class="word-manage-btns">
          <button type="button" class="mini-btn" data-action="edit" title="Sửa từ">✏️</button>
          <button type="button" class="mini-btn danger" data-action="delete" title="Xóa từ">🗑️</button>
        </div>
      </div>
    </article>
  `;
    })
    .join("");
}

function resetWordForm() {
  document.getElementById("word-form").reset();
  document.getElementById("edit-id").value = "";
  document.getElementById("form-title").textContent = "➕ Thêm từ mới";
  document.getElementById("btn-save-word").textContent = "Lưu vào sổ từ vựng";
  document.getElementById("btn-cancel-edit").classList.add("hidden");
  document.getElementById("form-suggest-info")?.classList.add("hidden");
  formSuggestIndex = 0;
  formSuggestLastHanzi = "";
}

function startEditWord(id) {
  const word = words.find((w) => w.id === id);
  if (!word) return;

  document.getElementById("edit-id").value = word.id;
  document.getElementById("input-hanzi").value = word.hanzi;
  document.getElementById("input-pinyin").value = word.pinyin || "";
  document.getElementById("input-meaning").value = word.meaning;
  document.getElementById("input-topic").value = word.topic || "";
  document.getElementById("input-example").value = word.exampleZh || "";
  document.getElementById("input-example-vi").value = word.exampleVi || "";
  document.getElementById("input-status").value = word.status || "unlearned";

  document.getElementById("form-title").textContent = "✏️ Chỉnh sửa từ vựng";
  document.getElementById("btn-save-word").textContent = "Cập nhật từ";
  document.getElementById("btn-cancel-edit").classList.remove("hidden");
  setMobileFormExpanded(true);
  document.getElementById("vocab-form-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
  document.getElementById("input-hanzi").focus();
}

function handleFormSubmit(e) {
  e.preventDefault();
  const editId = document.getElementById("edit-id").value;
  const hanzi = document.getElementById("input-hanzi").value.trim();
  const pinyin = document.getElementById("input-pinyin").value.trim();
  const meaning = document.getElementById("input-meaning").value.trim();
  const topic = document.getElementById("input-topic").value.trim() || "Chung";
  const exampleZh = document.getElementById("input-example").value.trim();
  const exampleVi = document.getElementById("input-example-vi").value.trim();
  const status = document.getElementById("input-status").value || "unlearned";

  if (!hanzi || !meaning) {
    showToast("Vui lòng nhập ít nhất Chữ Hán và Nghĩa tiếng Việt.");
    return;
  }

  if (editId) {
    const idx = words.findIndex((w) => w.id === editId);
    if (idx !== -1) {
      words[idx] = { ...words[idx], hanzi, pinyin, meaning, topic, exampleZh, exampleVi, status };
      showToast("Đã cập nhật từ vựng!");
    }
  } else {
    words.unshift({
      id: generateId(),
      hanzi,
      pinyin,
      meaning,
      topic,
      exampleZh,
      exampleVi,
      status,
      srsLevel: status === "mastered" ? 3 : status === "learned" ? 1 : 0,
      nextReviewAt:
        status === "learned"
          ? Date.now() + DAY_MS
          : status === "mastered"
          ? Date.now() + 7 * DAY_MS
          : null,
      createdAt: Date.now(),
    });
    if (status === "learned" || status === "mastered") recordStudyActivity(1);
    showToast(`Đã lưu từ "${hanzi}" vào sổ!`);
  }

  saveWords();
  resetWordForm();
  renderVocabList();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(words, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hanyunote-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã tải file sao lưu JSON!");
}

function importJson(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data)) throw new Error("Định dạng không hợp lệ");
      const valid = data.filter((item) => item && item.hanzi && item.meaning);
      if (valid.length === 0) {
        showToast("File không có từ vựng hợp lệ.");
        return;
      }
      // Gộp các từ mới chưa có ID trùng
      const existingIds = new Set(words.map((w) => w.id));
      let addedCount = 0;
      valid.forEach((item) => {
        const id = item.id && !existingIds.has(item.id) ? item.id : generateId();
        words.unshift({
          id,
          hanzi: String(item.hanzi),
          pinyin: String(item.pinyin || ""),
          meaning: String(item.meaning),
          topic: String(item.topic || "Chung"),
          exampleZh: String(item.exampleZh || ""),
          exampleVi: String(item.exampleVi || ""),
          status: normalizeStatus(item),
          createdAt: item.createdAt || Date.now(),
        });
        addedCount++;
      });
      saveWords();
      renderVocabList();
      showToast(`Đã nhập thành công ${addedCount} từ vựng!`);
    } catch {
      showToast("Không thể đọc file JSON. Hãy kiểm tra lại file.");
    }
  };
  reader.readAsText(file);
}

// ---------- 3.2. TAB LỘ TRÌNH HSK 3.0 & ÔN TẬP NGẮT QUÃNG (SRS) ----------
function ensureLessonWordsInVocab(lesson, silent = false) {
  if (!lesson) return 0;
  const existingSet = new Set(words.map((w) => w.hanzi.trim()));
  let added = 0;

  lesson.words.forEach((lw) => {
    if (existingSet.has(lw.hanzi.trim())) return;
    words.unshift({
      id: generateId(),
      hanzi: lw.hanzi,
      pinyin: lw.pinyin,
      meaning: lw.meaning,
      topic: `HSK 3.0 - Bài ${lesson.order}`,
      exampleZh: lw.exampleZh || "",
      exampleVi: lw.exampleVi || "",
      status: "unlearned",
      srsLevel: 0,
      nextReviewAt: null,
      createdAt: Date.now(),
    });
    existingSet.add(lw.hanzi.trim());
    added++;
  });

  if (added > 0) {
    saveWords();
    if (!silent) showToast(`Đã nạp ${added} từ mới của ${lesson.title} vào kho!`);
  } else if (!silent) {
    showToast("Toàn bộ từ của bài này đã có sẵn trong kho của bạn!");
  }
  return added;
}

function getDueSrsWords() {
  const now = Date.now();
  return words.filter(
    (w) =>
      (w.status === "learned" || w.status === "mastered") &&
      typeof w.nextReviewAt === "number" &&
      w.nextReviewAt <= now
  );
}

function renderSrsBanner() {
  const due = getDueSrsWords();
  const learnedAll = words.filter((w) => w.status === "learned" || w.status === "mastered");
  const dueCountEl = document.getElementById("srs-due-count");
  const summaryEl = document.getElementById("srs-summary-text");
  const startBtn = document.getElementById("btn-srs-start");

  if (!dueCountEl || !summaryEl || !startBtn) return;

  if (due.length > 0) {
    dueCountEl.textContent = String(due.length);
    summaryEl.textContent = `Bạn có ${due.length} từ đến hạn ôn tập hôm nay để tránh quên!`;
    startBtn.innerHTML = `🚀 Ôn tập ngay (<span id="srs-due-count">${due.length}</span>)`;
    startBtn.disabled = false;
  } else if (learnedAll.length > 0) {
    dueCountEl.textContent = "0";
    summaryEl.textContent = `Tuyệt vời! Hôm nay không còn từ quá hạn. Bạn vẫn có thể ôn tập sớm ${learnedAll.length} từ đã học.`;
    startBtn.innerHTML = `🔄 Ôn tập sớm (<span id="srs-due-count">${learnedAll.length}</span>)`;
    startBtn.disabled = false;
  } else {
    dueCountEl.textContent = "0";
    summaryEl.textContent = "Hãy đánh dấu '📘 Đã học' cho ít nhất 1 từ để hệ thống tự lên lịch nhắc ôn tập (1 → 3 → 7 → 14 ngày).";
    startBtn.innerHTML = `🚀 Ôn tập ngay (<span id="srs-due-count">0</span>)`;
    startBtn.disabled = true;
  }
}

function startSrsSession() {
  let pool = getDueSrsWords();
  if (pool.length === 0) {
    pool = words.filter((w) => w.status === "learned" || w.status === "mastered");
  }
  if (pool.length === 0) {
    showToast("Chưa có từ nào đã học để ôn tập SRS.");
    return;
  }

  srsQueue = shuffleArray(pool);
  document.getElementById("srs-review-box").classList.remove("hidden");
  showNextSrsCard();
}

function showNextSrsCard() {
  const box = document.getElementById("srs-review-box");
  if (srsQueue.length === 0) {
    srsCurrentWord = null;
    box.classList.add("hidden");
    showToast("🎉 Bạn đã hoàn thành phiên ôn tập SRS hôm nay!");
    renderRoadmapView();
    return;
  }

  srsCurrentWord = srsQueue[0];
  document.getElementById("srs-queue-left").textContent = String(srsQueue.length);

  const lvl = srsCurrentWord.srsLevel || 1;
  document.getElementById("srs-level-badge").textContent = `Bậc nhớ SRS ${lvl} / 5`;
  document.getElementById("srs-hanzi").textContent = srsCurrentWord.hanzi;
  document.getElementById("srs-pinyin").textContent = srsCurrentWord.pinyin || "";
  document.getElementById("srs-meaning").textContent = srsCurrentWord.meaning;

  const nextDays = SRS_INTERVAL_DAYS[Math.min(lvl, SRS_INTERVAL_DAYS.length - 1)];
  document.getElementById("srs-next-days").textContent = `+${nextDays} ngày`;

  document.getElementById("srs-smart-example").innerHTML = renderSmartExampleHtml(
    srsCurrentWord.hanzi,
    srsCurrentWord.meaning,
    srsCurrentWord.exampleZh,
    srsCurrentWord.exampleVi,
    "data-srs-speak-ex"
  );

  document.getElementById("btn-srs-reveal").classList.remove("hidden");
  document.getElementById("srs-answer-area").classList.add("hidden");
}

function gradeSrsCard(grade) {
  if (!srsCurrentWord) return;
  const target = words.find((w) => w.id === srsCurrentWord.id);
  srsQueue.shift();

  if (target) {
    if (grade === "again") {
      target.srsLevel = 0;
      target.status = "learned";
      target.nextReviewAt = Date.now();
      srsQueue.push(target);
      showToast(`"${target.hanzi}" sẽ xuất hiện lại cuối phiên ôn này!`);
    } else if (grade === "hard") {
      target.srsLevel = 1;
      target.status = "learned";
      target.nextReviewAt = Date.now() + SRS_INTERVAL_DAYS[0] * DAY_MS;
      recordStudyActivity(1);
      showToast(`Hẹn ôn lại "${target.hanzi}" sau 1 ngày.`);
    } else {
      const nextLvl = Math.min((target.srsLevel || 1) + 1, 5);
      const days = SRS_INTERVAL_DAYS[Math.min(nextLvl - 1, SRS_INTERVAL_DAYS.length - 1)];
      target.srsLevel = nextLvl;
      target.nextReviewAt = Date.now() + days * DAY_MS;
      if (nextLvl >= 3) target.status = "mastered";
      recordStudyActivity(1);
      showToast(`Tuyệt! "${target.hanzi}" lên bậc ${nextLvl} (+${days} ngày) ✅`);
    }
    saveWords();
  }

  showNextSrsCard();
}

function renderRoadmapView() {
  updateStreakUI();
  renderSrsBanner();

  const roadmap = getHsk3Roadmap();
  const vocabMap = new Map(words.map((w) => [w.hanzi.trim(), w]));

  let totalRoadmapWords = 0;
  let totalLearnedWords = 0;
  let completedLessons = 0;

  roadmap.forEach((lesson) => {
    totalRoadmapWords += lesson.words.length;
    let lessonDoneCount = 0;
    lesson.words.forEach((lw) => {
      const saved = vocabMap.get(lw.hanzi.trim());
      if (saved && (saved.status === "learned" || saved.status === "mastered")) {
        lessonDoneCount++;
      }
    });
    totalLearnedWords += lessonDoneCount;
    if (lessonDoneCount === lesson.words.length && lesson.words.length > 0) {
      completedLessons++;
    }
  });

  const overallPct = totalRoadmapWords > 0 ? Math.round((totalLearnedWords / totalRoadmapWords) * 100) : 0;
  document.getElementById("hsk-progress-pct").textContent = `${overallPct}%`;
  document.getElementById("hsk-progress-fill").style.width = `${overallPct}%`;
  document.getElementById("hsk-progress-text").textContent = `${totalLearnedWords} / ${totalRoadmapWords} từ đã học`;
  document.getElementById("hsk-lessons-done").textContent = `${completedLessons} / ${roadmap.length} bài hoàn thành`;

  const gridEl = document.getElementById("hsk-lesson-grid");
  const detailEl = document.getElementById("hsk-lesson-detail");

  if (selectedLessonId) {
    gridEl.classList.add("hidden");
    detailEl.classList.remove("hidden");
    renderLessonDetail(selectedLessonId);
    return;
  }

  gridEl.classList.remove("hidden");
  detailEl.classList.add("hidden");

  gridEl.innerHTML = roadmap
    .map((lesson) => {
      let done = 0;
      lesson.words.forEach((lw) => {
        const saved = vocabMap.get(lw.hanzi.trim());
        if (saved && (saved.status === "learned" || saved.status === "mastered")) done++;
      });
      const pct = Math.round((done / lesson.words.length) * 100);
      const isDone = done === lesson.words.length;
      const preview = lesson.words
        .slice(0, 7)
        .map((w) => w.hanzi)
        .join(" · ");

      return `
        <button type="button" class="lesson-card ${isDone ? "is-done" : ""}" data-open-lesson="${escapeHtml(lesson.id)}">
          <div class="lesson-card-top">
            <span class="hsk-pill">${escapeHtml(lesson.level)}</span>
            <span class="status-badge ${isDone ? "status-mastered" : done > 0 ? "status-learned" : "status-unlearned"}">
              ${isDone ? "✅ Hoàn thành" : done > 0 ? `${done}/${lesson.words.length} từ` : `${lesson.words.length} từ`}
            </span>
          </div>
          <h3>${escapeHtml(lesson.title)}</h3>
          <p>${escapeHtml(lesson.desc)}</p>
          <div class="lesson-preview-hanzi">${escapeHtml(preview)}...</div>
          <div class="progress-track">
            <div class="progress-fill ${isDone ? "fill-done" : ""}" style="width: ${pct}%;"></div>
          </div>
        </button>
      `;
    })
    .join("");
}

function renderLessonDetail(lessonId) {
  const lesson = getHsk3Roadmap().find((l) => l.id === lessonId);
  if (!lesson) {
    selectedLessonId = null;
    renderRoadmapView();
    return;
  }

  const vocabMap = new Map(words.map((w) => [w.hanzi.trim(), w]));
  let doneCount = 0;
  lesson.words.forEach((lw) => {
    const saved = vocabMap.get(lw.hanzi.trim());
    if (saved && (saved.status === "learned" || saved.status === "mastered")) doneCount++;
  });

  document.getElementById("detail-lesson-title").textContent = lesson.title;
  document.getElementById("detail-lesson-desc").textContent = lesson.desc;
  document.getElementById("detail-lesson-progress").textContent = `${doneCount} / ${lesson.words.length} từ đã học`;

  // Ngữ pháp
  document.getElementById("detail-grammar-list").innerHTML = lesson.grammar
    .map(
      (g) => `
      <div class="grammar-item">
        <div class="grammar-pattern">${escapeHtml(g.pattern)}</div>
        <div class="grammar-explain">${escapeHtml(g.explain)}</div>
        <div class="word-example-row">
          <span class="word-example-zh">${escapeHtml(g.exampleZh)}</span>
          <button type="button" class="mini-btn audio" data-lesson-speak="${escapeHtml(g.exampleZh)}">🔊</button>
        </div>
        <div class="word-example-vi">${escapeHtml(g.exampleVi)}</div>
      </div>
    `
    )
    .join("");

  // Hội thoại
  document.getElementById("detail-dialogue-list").innerHTML = lesson.dialogue
    .map(
      (d) => `
      <div class="dialogue-line">
        <span class="dialogue-speaker">${escapeHtml(d.speaker)}</span>
        <div class="dialogue-text">
          <div class="word-example-zh">${escapeHtml(d.zh)}</div>
          <div class="dialogue-pinyin">${escapeHtml(d.pinyin)}</div>
          <div class="word-example-vi">${escapeHtml(d.vi)}</div>
        </div>
        <button type="button" class="mini-btn audio" data-lesson-speak="${escapeHtml(d.zh)}">🔊</button>
      </div>
    `
    )
    .join("");

  // Từ vựng trong bài + câu ví dụ kết hợp từ đã học
  document.getElementById("detail-words-grid").innerHTML = lesson.words
    .map((lw) => {
      const saved = vocabMap.get(lw.hanzi.trim());
      const st = saved ? saved.status : "unlearned";
      const smartHtml = renderSmartExampleHtml(lw.hanzi, lw.meaning, lw.exampleZh, lw.exampleVi, "data-lesson-speak");

      return `
        <article class="word-card status-${escapeHtml(st)}" data-lesson-hanzi="${escapeHtml(lw.hanzi)}">
          <div class="word-card-top">
            <div>
              <div class="word-hanzi">${escapeHtml(lw.hanzi)}</div>
              <div class="word-pinyin">${escapeHtml(lw.pinyin)}</div>
            </div>
            <span class="source-badge ${saved ? "source-mine" : "source-dict"}">
              ${saved ? "Đã lưu trong kho" : "Chưa nạp kho"}
            </span>
          </div>

          <div class="word-meaning">${escapeHtml(lw.meaning)}</div>

          ${smartHtml}

          <div class="status-switch-row">
            <button type="button" class="mini-btn ${st === "unlearned" ? "unlearned-on" : ""}" data-lesson-set-status="unlearned">⬜ Chưa học</button>
            <button type="button" class="mini-btn ${st === "learned" ? "learned-on" : ""}" data-lesson-set-status="learned">📘 Đã học</button>
            <button type="button" class="mini-btn ${st === "mastered" ? "mastered-on" : ""}" data-lesson-set-status="mastered">✅ Đã thuộc</button>
          </div>

          <div class="word-actions">
            <div class="word-audio-btns">
              <button type="button" class="mini-btn audio" data-lesson-speak="${escapeHtml(lw.hanzi)}">🔊 Nghe</button>
              <button type="button" class="mini-btn audio" data-lesson-speak-slow="${escapeHtml(lw.hanzi)}">🐢 Chậm</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function playLessonDialogue() {
  const lesson = getHsk3Roadmap().find((l) => l.id === selectedLessonId);
  if (!lesson || !lesson.dialogue.length) return;
  if (!("speechSynthesis" in window)) return;

  dialogueStopFlag = false;
  let idx = 0;

  const playNext = () => {
    if (dialogueStopFlag || idx >= lesson.dialogue.length) return;
    const line = lesson.dialogue[idx++];
    speakChinese(line.zh);
    const waitMs = Math.max(2000, line.zh.length * 260);
    setTimeout(playNext, waitMs);
  };
  playNext();
}

function launchLessonExercise(targetTab) {
  const lesson = getHsk3Roadmap().find((l) => l.id === selectedLessonId);
  if (!lesson) return;
  ensureLessonWordsInVocab(lesson, true);
  activeLessonScopeId = lesson.id;
  switchTab(targetTab);
  showToast(`Đang luyện riêng ${lesson.title}!`);
}

// ---------- 3.5. TAB TÌM KIẾM & TRA TỪ ĐIỂN ----------
let cachedBuiltinDictionary = null;
let dictDisplayLimit = 60;

function getBuiltinDictionary() {
  if (cachedBuiltinDictionary) return cachedBuiltinDictionary;
  const seen = new Set();
  const merged = [];

  // Ưu tiên danh mục từ điển mở rộng (chủ đề rõ ràng), sau đó gộp thêm các từ riêng của HSK 3.0
  if (typeof BUILTIN_DICTIONARY !== "undefined" && Array.isArray(BUILTIN_DICTIONARY)) {
    BUILTIN_DICTIONARY.forEach((d) => {
      if (seen.has(d.hanzi)) return;
      seen.add(d.hanzi);
      merged.push(d);
    });
  }

  getHsk3Roadmap().forEach((lesson) => {
    lesson.words.forEach((w) => {
      if (seen.has(w.hanzi)) return;
      seen.add(w.hanzi);
      merged.push({ ...w, topic: `HSK 3.0 - Bài ${lesson.order}` });
    });
  });

  cachedBuiltinDictionary = merged;
  return merged;
}

function populateDictTopicFilter() {
  const select = document.getElementById("dict-topic-filter");
  if (!select) return;
  const topics = [...new Set(getBuiltinDictionary().map((d) => d.topic).filter(Boolean))].sort();
  select.innerHTML =
    '<option value="all">Tất cả chủ đề</option>' +
    topics.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
}

function renderDictionarySearch() {
  const grid = document.getElementById("dict-results-grid");
  const countEl = document.getElementById("dict-result-count");
  const query = document.getElementById("dict-search-input").value.trim();
  const scope = document.getElementById("dict-scope").value;
  const topicFilter = document.getElementById("dict-topic-filter").value;

  // Cập nhật thanh tra cứu mở rộng (Hanzii / Google Dịch / Tự thêm)
  const extBox = document.getElementById("dict-external-box");
  if (query) {
    extBox.classList.remove("hidden");
    document.getElementById("dict-ext-term").textContent = query;
    const encoded = encodeURIComponent(query);
    document.getElementById("ext-hanzii").href = `https://hanzii.net/search/word/${encoded}?hl=vi`;
    document.getElementById("ext-google").href = `https://translate.google.com/?sl=auto&tl=vi&text=${encoded}&op=translate`;
  } else {
    extBox.classList.add("hidden");
  }

  const savedHanziSet = new Set(words.map((w) => w.hanzi.trim()));
  const results = [];

  // 1. Tìm trong kho từ cá nhân
  if (scope === "all" || scope === "mine") {
    words.forEach((w) => {
      if (topicFilter !== "all" && w.topic !== topicFilter) return;
      if (matchesSearchQuery(w, query)) {
        results.push({ ...w, _source: "mine", _inVocab: true });
      }
    });
  }

  // 2. Tìm trong từ điển có sẵn
  if (scope === "all" || scope === "dict") {
    const shownMineHanzi = new Set(results.map((r) => r.hanzi.trim()));
    getBuiltinDictionary().forEach((d, idx) => {
      if (topicFilter !== "all" && d.topic !== topicFilter) return;
      // Khi chọn "all", tránh hiện trùng từ đã hiển thị từ kho cá nhân
      if (scope === "all" && shownMineHanzi.has(d.hanzi.trim())) return;
      if (matchesSearchQuery(d, query)) {
        results.push({
          ...d,
          _source: "dict",
          _dictIndex: idx,
          _inVocab: savedHanziSet.has(d.hanzi.trim()),
        });
      }
    });
  }

  countEl.textContent = `${results.length} kết quả`;

  if (results.length === 0) {
    grid.innerHTML = `
      <div class="card empty-state" style="grid-column: 1 / -1;">
        <p>Không tìm thấy từ "<strong>${escapeHtml(query)}</strong>" trong kho và từ điển tích hợp.</p>
        <p style="margin-top:8px; font-size:0.9rem;">Bạn có thể bấm <strong>📖 Hanzii</strong>, <strong>🌐 Google Dịch</strong> hoặc <strong>➕ Tự nhập từ này vào kho</strong> ngay phía trên!</p>
      </div>
    `;
    return;
  }

  // Giới hạn hiển thị theo trang (mỗi lần +60 từ) để mượt mà với kho từ điển lớn
  const visible = results.slice(0, dictDisplayLimit);
  const remaining = results.length - visible.length;

  const cardsHtml = visible
    .map((item) => {
      const isMine = item._source === "mine";
      const statusHtml = isMine
        ? `<span class="status-badge status-${escapeHtml(item.status)}">${STATUS_LABELS[item.status] || STATUS_LABELS.unlearned}</span>`
        : "";

      const actionBtn = isMine
        ? `<button type="button" class="mini-btn" data-dict-action="edit-mine" data-id="${escapeHtml(item.id)}">✏️ Sửa trong kho</button>`
        : item._inVocab
        ? `<span class="mini-btn mastered-on" style="cursor:default;">✅ Đã có trong kho</span>`
        : `<button type="button" class="mini-btn audio" data-dict-action="add-from-dict" data-index="${item._dictIndex}">➕ Lưu vào kho</button>`;

      return `
        <article class="word-card ${isMine ? `status-${escapeHtml(item.status)}` : ""}" data-hanzi="${escapeHtml(item.hanzi)}" data-example="${escapeHtml(item.exampleZh || "")}">
          <div class="word-card-top">
            <div>
              <div class="word-hanzi">${escapeHtml(item.hanzi)}</div>
              ${item.pinyin ? `<div class="word-pinyin">${escapeHtml(item.pinyin)}</div>` : ""}
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
              <span class="source-badge ${isMine ? "source-mine" : "source-dict"}">
                ${isMine ? "Kho của tôi" : "Từ điển"}
              </span>
              ${item.topic ? `<span class="topic-badge">${escapeHtml(item.topic)}</span>` : ""}
            </div>
          </div>

          <div class="word-meaning">${escapeHtml(item.meaning)}</div>

          ${
            item.exampleZh
              ? `
            <div class="word-example">
              <div class="word-example-row">
                <span class="word-example-zh">${escapeHtml(item.exampleZh)}</span>
                <button type="button" class="mini-btn audio" data-dict-action="speak-example" title="Nghe câu ví dụ">🗣️</button>
              </div>
              ${item.exampleVi ? `<div class="word-example-vi">${escapeHtml(item.exampleVi)}</div>` : ""}
            </div>
          `
              : ""
          }

          <div class="word-actions">
            <div class="word-audio-btns">
              <button type="button" class="mini-btn audio" data-dict-action="speak">🔊 Nghe</button>
              <button type="button" class="mini-btn audio" data-dict-action="speak-slow">🐢 Chậm</button>
            </div>
            <div class="word-manage-btns">
              ${statusHtml}
              ${actionBtn}
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const loadMoreHtml =
    remaining > 0
      ? `
      <div style="grid-column: 1 / -1; text-align:center; padding: 12px 0;">
        <button type="button" class="btn btn-outline" data-dict-action="load-more">
          ⬇️ Xem thêm từ (còn ${remaining} kết quả)
        </button>
      </div>
    `
      : "";

  grid.innerHTML = cardsHtml + loadMoreHtml;
}

function addWordFromDictionary(dictIndex) {
  const dict = getBuiltinDictionary();
  const entry = dict[dictIndex];
  if (!entry) return;

  const exists = words.some((w) => w.hanzi.trim() === entry.hanzi.trim());
  if (exists) {
    showToast(`Từ "${entry.hanzi}" đã có trong kho của bạn.`);
    renderDictionarySearch();
    return;
  }

  words.unshift({
    id: generateId(),
    hanzi: entry.hanzi,
    pinyin: entry.pinyin || "",
    meaning: entry.meaning,
    topic: entry.topic || "Chung",
    exampleZh: entry.exampleZh || "",
    exampleVi: entry.exampleVi || "",
    status: "unlearned",
    createdAt: Date.now(),
  });
  saveWords();
  renderDictionarySearch();
  showToast(`Đã lưu "${entry.hanzi}" vào kho từ vựng! ➕`);
}

function quickAddSearchTermToForm() {
  const term = document.getElementById("dict-search-input").value.trim();
  switchTab("vocab");
  resetWordForm();
  setMobileFormExpanded(true);
  if (!term) return;

  // Nếu chứa ký tự chữ Hán -> điền sẵn vào ô Chữ Hán, ngược lại điền vào Nghĩa tiếng Việt
  if (/[\u4e00-\u9fff]/.test(term)) {
    document.getElementById("input-hanzi").value = term;
    document.getElementById("input-pinyin").focus();
  } else {
    document.getElementById("input-meaning").value = term;
    document.getElementById("input-hanzi").focus();
  }
}

// ---------- 4. TAB FLASHCARD ----------
function buildFlashcardDeck(shouldShuffle = false) {
  const filter = document.getElementById("fc-filter").value;
  const baseWords = getScopedWords();
  let list = baseWords.filter((w) => (filter === "all" ? true : w.status === filter));

  if (shouldShuffle) {
    list = shuffleArray(list);
  }

  fcDeck = list;
  fcIndex = 0;
  renderFlashcard();
}

function renderFlashcard() {
  const stage = document.getElementById("fc-stage");
  const empty = document.getElementById("fc-empty");
  const counter = document.getElementById("fc-counter");
  const cardEl = document.getElementById("flashcard");

  if (fcDeck.length === 0) {
    stage.classList.add("hidden");
    empty.classList.remove("hidden");
    counter.textContent = "0 / 0";
    return;
  }

  stage.classList.remove("hidden");
  empty.classList.add("hidden");
  cardEl.classList.remove("flipped");

  if (fcIndex >= fcDeck.length) fcIndex = 0;
  if (fcIndex < 0) fcIndex = fcDeck.length - 1;

  const w = fcDeck[fcIndex];
  counter.textContent = `${fcIndex + 1} / ${fcDeck.length}`;

  document.getElementById("fc-topic-badge").textContent = w.topic || "Chung";
  document.getElementById("fc-hanzi").textContent = w.hanzi;

  const showPinyin = document.getElementById("fc-show-pinyin").checked;
  const frontPinyin = document.getElementById("fc-front-pinyin");
  frontPinyin.textContent = w.pinyin || "";
  frontPinyin.classList.toggle("hidden", !showPinyin || !w.pinyin);

  document.getElementById("fc-back-hanzi").textContent = w.hanzi;
  document.getElementById("fc-back-pinyin").textContent = w.pinyin || "";
  document.getElementById("fc-meaning").textContent = w.meaning;

  const exampleBox = document.getElementById("fc-example-box");
  const smartList = getSmartExamplesForWord(w.hanzi, w.meaning, w.exampleZh, w.exampleVi);
  const chosenEx = smartList.length > 0 ? smartList[0] : w.exampleZh ? { zh: w.exampleZh, vi: w.exampleVi, matched: [] } : null;

  if (chosenEx && chosenEx.zh) {
    exampleBox.classList.remove("hidden");
    const learnedList = getLearnedWordsList();
    document.getElementById("fc-example-zh").innerHTML = highlightChineseSentence(chosenEx.zh, w.hanzi, learnedList);
    document.getElementById("fc-example-vi").textContent =
      (chosenEx.vi || "") +
      (chosenEx.matched && chosenEx.matched.length > 0
        ? ` (✨ Kết hợp: ${chosenEx.matched
            .slice(0, 4)
            .map((m) => m.hanzi)
            .join(", ")})`
        : "");
    exampleBox.dataset.activeZh = chosenEx.zh;
  } else {
    exampleBox.classList.add("hidden");
    exampleBox.dataset.activeZh = "";
  }
}

function gradeCurrentFlashcard(newStatus) {
  if (fcDeck.length === 0) return;
  const current = fcDeck[fcIndex];
  const target = words.find((w) => w.id === current.id);
  if (target) {
    setWordStatusWithSrs(target, newStatus, true);
    current.status = newStatus;
  }
  showToast(`Đã đánh dấu: ${STATUS_LABELS[newStatus]}`);
  fcIndex = (fcIndex + 1) % fcDeck.length;
  renderFlashcard();
}

// ---------- 4.5. TAB NHÌN TỪ VIẾT PINYIN / NGHĨA (TYPING) ----------
function normalizePinyinLoose(str) {
  const toneMap = {
    ā: "a", á: "a", ǎ: "a", à: "a",
    ē: "e", é: "e", ě: "e", è: "e",
    ī: "i", í: "i", ǐ: "i", ì: "i",
    ō: "o", ó: "o", ǒ: "o", ò: "o",
    ū: "u", ú: "u", ǔ: "u", ù: "u",
    ǖ: "v", ǘ: "v", ǚ: "v", ǜ: "v", ü: "v",
  };
  return String(str || "")
    .toLowerCase()
    .replace(/u:/g, "v")
    .split("")
    .map((ch) => toneMap[ch] || ch)
    .join("")
    .replace(/[1-5]/g, "")
    .replace(/[^a-z]/g, "");
}

function normalizePinyinStrict(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/u:/g, "ü")
    .replace(/\s+/g, "");
}

function isPinyinMatch(userInput, targetPinyin, strictTone) {
  if (!userInput.trim()) return false;
  if (strictTone) {
    return normalizePinyinStrict(userInput) === normalizePinyinStrict(targetPinyin);
  }
  return normalizePinyinLoose(userInput) === normalizePinyinLoose(targetPinyin);
}

function normalizeVietnameseMeaning(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[.,!?;:"'"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isMeaningMatch(userInput, targetMeaning) {
  const userNorm = normalizeVietnameseMeaning(userInput);
  if (!userNorm) return false;

  const fullNorm = normalizeVietnameseMeaning(targetMeaning);
  if (userNorm === fullNorm) return true;

  // Bỏ phần ghi chú trong ngoặc đơn, ví dụ: "Ngon (đồ ăn)" -> "ngon"
  const noParen = normalizeVietnameseMeaning(targetMeaning.replace(/\([^)]*\)/g, ""));
  if (noParen && userNorm === noParen) return true;

  // Chấp nhận nếu khớp 1 trong các nghĩa phân tách bằng dấu phẩy / gạch chéo
  const parts = targetMeaning
    .replace(/\([^)]*\)/g, "")
    .split(/[,/;]/)
    .map((p) => normalizeVietnameseMeaning(p))
    .filter(Boolean);
  return parts.includes(userNorm);
}

function getTypingPool() {
  const mode = document.getElementById("type-mode").value;
  const filter = document.getElementById("type-filter").value;

  return getScopedWords().filter((w) => {
    if (filter !== "all" && w.status !== filter) return false;
    if ((mode === "pinyin" || mode === "both") && !(w.pinyin || "").trim()) return false;
    return true;
  });
}

function updateTypingQuickStatusButtons(status) {
  const badge = document.getElementById("type-status-badge");
  badge.textContent = STATUS_LABELS[status] || STATUS_LABELS.unlearned;
  badge.className = `status-badge status-${status}`;

  document.querySelectorAll("#type-quick-status button[data-set-status]").forEach((btn) => {
    const s = btn.dataset.setStatus;
    btn.className = "mini-btn";
    if (s === status) {
      if (s === "unlearned") btn.classList.add("unlearned-on");
      if (s === "learned") btn.classList.add("learned-on");
      if (s === "mastered") btn.classList.add("mastered-on");
    }
  });
}

function resetTyping() {
  typingState.score = 0;
  typingState.totalAnswered = 0;
  typingState.queue = [];
  document.getElementById("type-score").textContent = "0";
  document.getElementById("type-answered").textContent = "0";
  nextTypingQuestion(true);
}

function nextTypingQuestion(rebuildQueue = false) {
  const stage = document.getElementById("type-stage");
  const empty = document.getElementById("type-empty");
  const pool = getTypingPool();

  if (pool.length === 0) {
    stage.classList.add("hidden");
    empty.classList.remove("hidden");
    typingState.currentWord = null;
    return;
  }

  stage.classList.remove("hidden");
  empty.classList.add("hidden");

  if (rebuildQueue || typingState.queue.length === 0) {
    typingState.queue = shuffleArray(pool);
    // Tránh lặp lại đúng từ vừa làm nếu còn nhiều hơn 1 từ
    if (
      typingState.currentWord &&
      typingState.queue.length > 1 &&
      typingState.queue[0].id === typingState.currentWord.id
    ) {
      const first = typingState.queue.shift();
      typingState.queue.push(first);
    }
  }

  const word = typingState.queue.shift();
  typingState.currentWord = word;
  typingState.checked = false;

  const mode = document.getElementById("type-mode").value;
  const pinyinGroup = document.getElementById("type-pinyin-group");
  const meaningGroup = document.getElementById("type-meaning-group");
  const pinyinInput = document.getElementById("type-input-pinyin");
  const meaningInput = document.getElementById("type-input-meaning");

  pinyinGroup.classList.toggle("hidden", mode === "meaning");
  meaningGroup.classList.toggle("hidden", mode === "pinyin");

  pinyinInput.value = "";
  meaningInput.value = "";
  pinyinInput.disabled = false;
  meaningInput.disabled = false;

  document.getElementById("type-topic").textContent = word.topic || "Chung";
  document.getElementById("type-hanzi").textContent = word.hanzi;
  updateTypingQuickStatusButtons(word.status);

  const feedbackEl = document.getElementById("type-feedback");
  feedbackEl.classList.add("hidden");
  feedbackEl.className = "quiz-feedback hidden";

  document.getElementById("type-quick-status").classList.add("hidden");
  document.getElementById("btn-type-check").classList.remove("hidden");
  document.getElementById("btn-type-next").classList.add("hidden");

  if (activeTab === "typing") {
    if (mode === "meaning") {
      meaningInput.focus();
    } else {
      pinyinInput.focus();
    }
  }
}

function showTypingResult(isCorrect, skipped = false, detailMsg = "") {
  const word = typingState.currentWord;
  if (!word) return;

  typingState.checked = true;
  typingState.totalAnswered++;
  if (isCorrect) {
    typingState.score++;
    recordStudyActivity(1);
  }

  document.getElementById("type-score").textContent = String(typingState.score);
  document.getElementById("type-answered").textContent = String(typingState.totalAnswered);

  document.getElementById("type-input-pinyin").disabled = true;
  document.getElementById("type-input-meaning").disabled = true;
  document.getElementById("btn-type-check").classList.add("hidden");
  document.getElementById("btn-type-next").classList.remove("hidden");
  document.getElementById("type-quick-status").classList.remove("hidden");
  updateTypingQuickStatusButtons(word.status);

  const feedbackEl = document.getElementById("type-feedback");
  feedbackEl.classList.remove("hidden");
  feedbackEl.classList.add(isCorrect ? "ok" : "bad");

  const headline = skipped
    ? "👀 Đã hiển thị đáp án:"
    : isCorrect
    ? "✅ Chính xác!"
    : "❌ Chưa đúng!";

  const exampleHtml = word.exampleZh
    ? `
    <div style="margin-top:8px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <div>
        <strong class="hanzi-text">${escapeHtml(word.exampleZh)}</strong>
        ${word.exampleVi ? `<div class="example-vi">${escapeHtml(word.exampleVi)}</div>` : ""}
      </div>
      <button type="button" id="btn-type-speak-ex" class="btn btn-soft btn-sm">🗣️ Nghe câu ví dụ</button>
    </div>
  `
    : "";

  feedbackEl.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <div>
        <strong>${headline}</strong>
        <strong class="hanzi-text">${escapeHtml(word.hanzi)}</strong>
        ${word.pinyin ? `(${escapeHtml(word.pinyin)})` : ""} — ${escapeHtml(word.meaning)}
        ${detailMsg ? `<div style="margin-top:4px; font-size:0.86rem;">${detailMsg}</div>` : ""}
      </div>
      <button type="button" id="btn-type-speak-ans" class="btn btn-soft btn-sm">🔊 Nghe từ</button>
    </div>
    ${exampleHtml}
  `;

  document.getElementById("btn-type-speak-ans").addEventListener("click", () => speakChinese(word.hanzi));
  const exBtn = document.getElementById("btn-type-speak-ex");
  if (exBtn) {
    exBtn.addEventListener("click", () => speakChinese(word.exampleZh));
  }
}

function handleTypingSubmit(e) {
  e.preventDefault();
  if (!typingState.currentWord) return;

  // Nếu đã kiểm tra rồi mà bấm Enter thì sang từ tiếp theo
  if (typingState.checked) {
    nextTypingQuestion(false);
    return;
  }

  const word = typingState.currentWord;
  const mode = document.getElementById("type-mode").value;
  const strictTone = document.getElementById("type-strict-tone").checked;
  const userPinyin = document.getElementById("type-input-pinyin").value;
  const userMeaning = document.getElementById("type-input-meaning").value;

  if (mode === "pinyin") {
    if (!userPinyin.trim()) {
      showToast("Hãy nhập Pinyin trước khi kiểm tra!");
      return;
    }
    const ok = isPinyinMatch(userPinyin, word.pinyin, strictTone);
    showTypingResult(ok, false);
  } else if (mode === "meaning") {
    if (!userMeaning.trim()) {
      showToast("Hãy nhập nghĩa tiếng Việt trước khi kiểm tra!");
      return;
    }
    const ok = isMeaningMatch(userMeaning, word.meaning);
    showTypingResult(ok, false);
  } else {
    if (!userPinyin.trim() || !userMeaning.trim()) {
      showToast("Hãy nhập đủ cả Pinyin và Nghĩa tiếng Việt!");
      return;
    }
    const pyOk = isPinyinMatch(userPinyin, word.pinyin, strictTone);
    const mnOk = isMeaningMatch(userMeaning, word.meaning);
    const detail = `Pinyin: ${pyOk ? "✅ Đúng" : "❌ Sai"} • Nghĩa: ${mnOk ? "✅ Đúng" : "❌ Sai"}`;
    showTypingResult(pyOk && mnOk, false, detail);
  }
}

// ---------- 5. TAB MATCHING (GHÉP THẺ) ----------
function stopMatchTimer() {
  if (matchState.timerId) {
    clearInterval(matchState.timerId);
    matchState.timerId = null;
  }
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function startMatchingGame() {
  stopMatchTimer();
  const board = document.getElementById("match-board");
  const empty = document.getElementById("match-empty");
  const winBanner = document.getElementById("match-win");
  winBanner.classList.add("hidden");

  const pool = getScopedWords();
  if (pool.length < 2) {
    board.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  board.classList.remove("hidden");
  empty.classList.add("hidden");

  const requestedCount = parseInt(document.getElementById("match-count").value, 10);
  const pairCount = Math.min(requestedCount, pool.length);
  const chosen = shuffleArray(pool).slice(0, pairCount);

  matchState = {
    selectedLeft: null,
    selectedRight: null,
    matchedIds: new Set(),
    totalPairs: pairCount,
    mistakes: 0,
    seconds: 0,
    timerId: null,
    locked: false,
  };

  document.getElementById("match-matched").textContent = "0";
  document.getElementById("match-total").textContent = String(pairCount);
  document.getElementById("match-timer").textContent = "00:00";

  const showPinyin = document.getElementById("match-show-pinyin").checked;
  const leftItems = shuffleArray(chosen);
  const rightItems = shuffleArray(chosen);

  const leftContainer = document.getElementById("match-left");
  const rightContainer = document.getElementById("match-right");

  leftContainer.innerHTML = leftItems
    .map(
      (w) => `
    <button type="button" class="match-tile" data-side="left" data-id="${escapeHtml(w.id)}" data-hanzi="${escapeHtml(w.hanzi)}">
      <div>
        <span class="match-hanzi">${escapeHtml(w.hanzi)}</span>
        ${showPinyin && w.pinyin ? `<span class="match-pinyin">${escapeHtml(w.pinyin)}</span>` : ""}
      </div>
      <span aria-hidden="true">🔊</span>
    </button>
  `
    )
    .join("");

  rightContainer.innerHTML = rightItems
    .map(
      (w) => `
    <button type="button" class="match-tile" data-side="right" data-id="${escapeHtml(w.id)}">
      <span class="match-vi">${escapeHtml(w.meaning)}</span>
    </button>
  `
    )
    .join("");

  matchState.timerId = setInterval(() => {
    matchState.seconds++;
    document.getElementById("match-timer").textContent = formatTime(matchState.seconds);
  }, 1000);
}

function handleMatchTileClick(tile) {
  if (matchState.locked || tile.classList.contains("matched")) return;

  const side = tile.dataset.side;
  if (side === "left") {
    speakChinese(tile.dataset.hanzi);
    if (matchState.selectedLeft) matchState.selectedLeft.classList.remove("selected");
    matchState.selectedLeft = tile;
    tile.classList.add("selected");
  } else {
    if (matchState.selectedRight) matchState.selectedRight.classList.remove("selected");
    matchState.selectedRight = tile;
    tile.classList.add("selected");
  }

  if (matchState.selectedLeft && matchState.selectedRight) {
    const left = matchState.selectedLeft;
    const right = matchState.selectedRight;
    const isCorrect = left.dataset.id === right.dataset.id;

    if (isCorrect) {
      left.classList.remove("selected");
      right.classList.remove("selected");
      left.classList.add("matched");
      right.classList.add("matched");
      left.disabled = true;
      right.disabled = true;

      matchState.matchedIds.add(left.dataset.id);
      matchState.selectedLeft = null;
      matchState.selectedRight = null;
      document.getElementById("match-matched").textContent = String(matchState.matchedIds.size);

      if (matchState.matchedIds.size === matchState.totalPairs) {
        stopMatchTimer();
        recordStudyActivity(matchState.totalPairs);
        document.getElementById("match-win-summary").textContent =
          `Hoàn thành ${matchState.totalPairs} cặp trong ${formatTime(matchState.seconds)} • Số lần chọn nhầm: ${matchState.mistakes}.`;
        document.getElementById("match-win").classList.remove("hidden");
      }
    } else {
      matchState.mistakes++;
      matchState.locked = true;
      left.classList.add("wrong");
      right.classList.add("wrong");

      setTimeout(() => {
        left.classList.remove("selected", "wrong");
        right.classList.remove("selected", "wrong");
        matchState.selectedLeft = null;
        matchState.selectedRight = null;
        matchState.locked = false;
      }, 450);
    }
  }
}

// ---------- 6. TAB TRẮC NGHIỆM & LUYỆN NGHE (QUIZ) ----------
function resetQuiz() {
  quizState.score = 0;
  quizState.totalAnswered = 0;
  document.getElementById("quiz-score").textContent = "0";
  document.getElementById("quiz-answered").textContent = "0";
  nextQuizQuestion();
}

function nextQuizQuestion() {
  const stage = document.getElementById("quiz-stage");
  const empty = document.getElementById("quiz-empty");

  const basePool = getScopedWords();
  if (basePool.length < 4) {
    stage.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  stage.classList.remove("hidden");
  empty.classList.add("hidden");

  const mode = document.getElementById("quiz-mode").value;
  const pool = shuffleArray(basePool);
  const correct = pool[0];
  const distractors = pool.slice(1, 4);
  const options = shuffleArray([correct, ...distractors]);

  quizState.currentWord = correct;
  quizState.answered = false;

  const promptArea = document.getElementById("quiz-prompt-area");
  const optionsEl = document.getElementById("quiz-options");
  const feedbackEl = document.getElementById("quiz-feedback");
  const nextBtn = document.getElementById("btn-quiz-next");

  feedbackEl.classList.add("hidden");
  feedbackEl.className = "quiz-feedback hidden";
  nextBtn.classList.add("hidden");

  if (mode === "listen") {
    promptArea.innerHTML = `
      <p class="quiz-label">Bấm nghe rồi chọn nghĩa đúng của từ tiếng Trung:</p>
      <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
        <button type="button" id="btn-quiz-play" class="btn btn-primary">🔊 Nghe phát âm</button>
        <button type="button" id="btn-quiz-play-slow" class="btn btn-soft">🐢 Nghe chậm</button>
      </div>
    `;
    document.getElementById("btn-quiz-play").addEventListener("click", () => speakChinese(correct.hanzi));
    document.getElementById("btn-quiz-play-slow").addEventListener("click", () => speakChinese(correct.hanzi, 0.58));

    optionsEl.innerHTML = options
      .map(
        (opt) => `
      <button type="button" class="quiz-opt" data-id="${escapeHtml(opt.id)}">
        ${escapeHtml(opt.meaning)}
      </button>
    `
      )
      .join("");

    // Tự động đọc khi vào câu hỏi luyện nghe (nếu đang ở tab quiz)
    if (activeTab === "quiz") {
      setTimeout(() => speakChinese(correct.hanzi), 150);
    }
  } else if (mode === "read") {
    promptArea.innerHTML = `
      <p class="quiz-label">Từ tiếng Trung dưới đây có nghĩa là gì?</p>
      <div class="quiz-big-hanzi">${escapeHtml(correct.hanzi)}</div>
      <button type="button" id="btn-quiz-play" class="btn btn-soft btn-sm">🔊 Nghe gợi ý</button>
    `;
    document.getElementById("btn-quiz-play").addEventListener("click", () => speakChinese(correct.hanzi));

    optionsEl.innerHTML = options
      .map(
        (opt) => `
      <button type="button" class="quiz-opt" data-id="${escapeHtml(opt.id)}">
        ${escapeHtml(opt.meaning)}
      </button>
    `
      )
      .join("");
  } else {
    promptArea.innerHTML = `
      <p class="quiz-label">Chọn chữ Hán tương ứng với nghĩa tiếng Việt:</p>
      <div class="quiz-big-text">"${escapeHtml(correct.meaning)}"</div>
    `;

    optionsEl.innerHTML = options
      .map(
        (opt) => `
      <button type="button" class="quiz-opt" data-id="${escapeHtml(opt.id)}">
        <span class="quiz-opt-zh">${escapeHtml(opt.hanzi)}</span>
        ${opt.pinyin ? `<span class="quiz-opt-py">${escapeHtml(opt.pinyin)}</span>` : ""}
      </button>
    `
      )
      .join("");
  }
}

function handleQuizAnswer(btn) {
  if (quizState.answered || !quizState.currentWord) return;
  quizState.answered = true;
  quizState.totalAnswered++;

  const correct = quizState.currentWord;
  const chosenId = btn.dataset.id;
  const isRight = chosenId === correct.id;

  if (isRight) {
    quizState.score++;
    recordStudyActivity(1);
    btn.classList.add("correct");
  } else {
    btn.classList.add("incorrect");
    const rightBtn = document.querySelector(`.quiz-opt[data-id="${CSS.escape(correct.id)}"]`);
    if (rightBtn) rightBtn.classList.add("correct");
  }

  document.querySelectorAll(".quiz-opt").forEach((b) => (b.disabled = true));
  document.getElementById("quiz-score").textContent = String(quizState.score);
  document.getElementById("quiz-answered").textContent = String(quizState.totalAnswered);

  const feedbackEl = document.getElementById("quiz-feedback");
  feedbackEl.classList.remove("hidden");
  feedbackEl.classList.add(isRight ? "ok" : "bad");

  const exampleHtml = correct.exampleZh
    ? `
    <div style="margin-top:8px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <div>
        <strong class="hanzi-text">${escapeHtml(correct.exampleZh)}</strong>
        ${correct.exampleVi ? `<div class="example-vi">${escapeHtml(correct.exampleVi)}</div>` : ""}
      </div>
      <button type="button" id="btn-quiz-speak-ex" class="btn btn-soft btn-sm">🗣️ Nghe câu ví dụ</button>
    </div>
  `
    : "";

  feedbackEl.innerHTML = `
    <div>
      <strong>${isRight ? "✅ Chính xác!" : "❌ Chưa đúng!"}</strong>
      Đáp án: <strong class="hanzi-text">${escapeHtml(correct.hanzi)}</strong>
      ${correct.pinyin ? `(${escapeHtml(correct.pinyin)})` : ""} — ${escapeHtml(correct.meaning)}
    </div>
    ${exampleHtml}
  `;

  const exBtn = document.getElementById("btn-quiz-speak-ex");
  if (exBtn) {
    exBtn.addEventListener("click", () => speakChinese(correct.exampleZh));
  }

  document.getElementById("btn-quiz-next").classList.remove("hidden");
}

// ---------- 7. GẮN SỰ KIỆN (EVENT LISTENERS) ----------
function bindEvents() {
  // Chuyển tab (Máy tính)
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Chuyển tab (Thanh điều hướng cố định dưới đáy trên điện thoại)
  document.querySelectorAll(".mnav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.mobileNav;
      if (target === "practice") {
        switchTab(lastPracticeTab);
      } else {
        switchTab(target);
      }
    });
  });

  // Thanh chuyển 3 bài tập nhanh trên điện thoại
  document.querySelectorAll("#mobile-practice-switcher .practice-pill").forEach((pill) => {
    pill.addEventListener("click", () => switchTab(pill.dataset.tab));
  });

  // Thu gọn / Mở rộng menu đầu trang (Hồ sơ, Thống kê, Giọng đọc) trên điện thoại
  document.getElementById("btn-mobile-header-toggle").addEventListener("click", () => {
    const header = document.getElementById("site-header");
    const btn = document.getElementById("btn-mobile-header-toggle");
    const isCompact = header.classList.toggle("mobile-header-compact");
    btn.textContent = isCompact ? "⚙️ Menu ▾" : "✕ Thu gọn";
    btn.setAttribute("aria-expanded", isCompact ? "false" : "true");
  });

  // Thu gọn / Mở rộng form thêm từ trên điện thoại
  document.getElementById("btn-toggle-mobile-form").addEventListener("click", () => {
    const card = document.getElementById("vocab-form-card");
    const isCollapsed = card.classList.contains("mobile-collapsed");
    setMobileFormExpanded(isCollapsed);
  });

  // Form thêm/sửa từ
  document.getElementById("word-form").addEventListener("submit", handleFormSubmit);
  document.getElementById("btn-cancel-edit").addEventListener("click", resetWordForm);

  // Nút nghe thử trong form
  document.getElementById("btn-preview-word").addEventListener("click", () => {
    speakChinese(document.getElementById("input-hanzi").value);
  });
  document.getElementById("btn-preview-example").addEventListener("click", () => {
    speakChinese(document.getElementById("input-example").value);
  });

  // Nút gợi ý câu ví dụ kết hợp các từ đã học trong form thêm từ
  document.getElementById("btn-suggest-example").addEventListener("click", () => {
    const hanzi = document.getElementById("input-hanzi").value.trim();
    const meaning = document.getElementById("input-meaning").value.trim();
    if (!hanzi) {
      showToast("Hãy nhập Chữ Hán trước để hệ thống gợi ý câu ví dụ!");
      document.getElementById("input-hanzi").focus();
      return;
    }

    const candidates = getSmartExamplesForWord(hanzi, meaning);
    if (candidates.length === 0) return;

    if (formSuggestLastHanzi !== hanzi) {
      formSuggestIndex = 0;
      formSuggestLastHanzi = hanzi;
    } else {
      formSuggestIndex = (formSuggestIndex + 1) % candidates.length;
    }

    const pick = candidates[formSuggestIndex];
    document.getElementById("input-example").value = pick.zh;
    document.getElementById("input-example-vi").value = pick.vi || "";

    const infoEl = document.getElementById("form-suggest-info");
    infoEl.classList.remove("hidden");
    infoEl.textContent =
      pick.matched.length > 0
        ? `✨ Gợi ý ${formSuggestIndex + 1}/${candidates.length} — Kết hợp ${pick.matched.length} từ bạn đã học: ${pick.matched
            .slice(0, 6)
            .map((m) => m.hanzi)
            .join(", ")} (bấm lại để đổi câu khác)`
        : `✨ Gợi ý ${formSuggestIndex + 1}/${candidates.length} (bấm lại để đổi câu khác)`;
  });

  // Thanh banner scope bài học HSK 3.0
  document.getElementById("btn-scope-back").addEventListener("click", () => {
    if (activeLessonScopeId) selectedLessonId = activeLessonScopeId;
    switchTab("roadmap");
  });
  document.getElementById("btn-scope-clear").addEventListener("click", () => {
    activeLessonScopeId = null;
    updateLessonScopeBanner();
    switchTab(activeTab);
    showToast("Đã chuyển về luyện tập toàn bộ kho từ vựng.");
  });

  // Tab Lộ trình HSK 3.0, Streak & SRS
  document.getElementById("today-goal-select").addEventListener("change", (e) => {
    activityData.goal = parseInt(e.target.value, 10) || 10;
    saveActivity();
  });
  document.getElementById("btn-srs-start").addEventListener("click", startSrsSession);
  document.getElementById("btn-srs-close").addEventListener("click", () => {
    document.getElementById("srs-review-box").classList.add("hidden");
  });
  document.getElementById("btn-srs-speak").addEventListener("click", () => {
    if (srsCurrentWord) speakChinese(srsCurrentWord.hanzi);
  });
  document.getElementById("btn-srs-speak-slow").addEventListener("click", () => {
    if (srsCurrentWord) speakChinese(srsCurrentWord.hanzi, 0.6);
  });
  document.getElementById("btn-srs-reveal").addEventListener("click", () => {
    document.getElementById("btn-srs-reveal").classList.add("hidden");
    document.getElementById("srs-answer-area").classList.remove("hidden");
  });
  document.getElementById("srs-review-box").addEventListener("click", (e) => {
    const speakBtn = e.target.closest("button[data-srs-speak-ex]");
    if (speakBtn) {
      speakChinese(speakBtn.dataset.srsSpeakEx);
      return;
    }
    const gradeBtn = e.target.closest("button[data-srs-grade]");
    if (gradeBtn) {
      gradeSrsCard(gradeBtn.dataset.srsGrade);
    }
  });

  document.getElementById("hsk-lesson-grid").addEventListener("click", (e) => {
    const card = e.target.closest("button[data-open-lesson]");
    if (!card) return;
    selectedLessonId = card.dataset.openLesson;
    renderRoadmapView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("btn-lesson-back").addEventListener("click", () => {
    dialogueStopFlag = true;
    selectedLessonId = null;
    renderRoadmapView();
  });

  document.getElementById("btn-lesson-import-all").addEventListener("click", () => {
    const lesson = getHsk3Roadmap().find((l) => l.id === selectedLessonId);
    if (lesson) {
      ensureLessonWordsInVocab(lesson, false);
      renderRoadmapView();
    }
  });

  document.getElementById("btn-play-dialogue").addEventListener("click", playLessonDialogue);

  document.getElementById("hsk-lesson-detail").addEventListener("click", (e) => {
    const launchBtn = e.target.closest("button[data-lesson-launch]");
    if (launchBtn) {
      launchLessonExercise(launchBtn.dataset.lessonLaunch);
      return;
    }
    const speakBtn = e.target.closest("button[data-lesson-speak]");
    if (speakBtn) {
      speakChinese(speakBtn.dataset.lessonSpeak);
      return;
    }
    const slowBtn = e.target.closest("button[data-lesson-speak-slow]");
    if (slowBtn) {
      speakChinese(slowBtn.dataset.lessonSpeakSlow, 0.6);
      return;
    }
    const statusBtn = e.target.closest("button[data-lesson-set-status]");
    if (statusBtn) {
      const card = statusBtn.closest(".word-card");
      const hanzi = card?.dataset.lessonHanzi;
      const newStatus = statusBtn.dataset.lessonSetStatus;
      const lesson = getHsk3Roadmap().find((l) => l.id === selectedLessonId);
      if (!hanzi || !lesson) return;

      let target = words.find((w) => w.hanzi.trim() === hanzi.trim());
      if (!target) {
        const lw = lesson.words.find((item) => item.hanzi.trim() === hanzi.trim());
        if (!lw) return;
        target = {
          id: generateId(),
          hanzi: lw.hanzi,
          pinyin: lw.pinyin,
          meaning: lw.meaning,
          topic: `HSK 3.0 - Bài ${lesson.order}`,
          exampleZh: lw.exampleZh || "",
          exampleVi: lw.exampleVi || "",
          status: "unlearned",
          srsLevel: 0,
          nextReviewAt: null,
          createdAt: Date.now(),
        };
        words.unshift(target);
      }
      setWordStatusWithSrs(target, newStatus, true);
      renderRoadmapView();
      showToast(`"${hanzi}" → ${STATUS_LABELS[newStatus]}`);
    }
  });

  // Thanh chèn nhanh dấu Pinyin (Form thêm từ)
  document.querySelectorAll("#word-form .tone-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById("input-pinyin");
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const char = btn.dataset.char;
      input.value = input.value.slice(0, start) + char + input.value.slice(end);
      input.focus();
      input.setSelectionRange(start + char.length, start + char.length);
    });
  });

  // Thanh chèn nhanh dấu Pinyin (Tab luyện viết)
  document.querySelectorAll("#type-tone-bar .tone-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById("type-input-pinyin");
      if (input.disabled) return;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const char = btn.dataset.char;
      input.value = input.value.slice(0, start) + char + input.value.slice(end);
      input.focus();
      input.setSelectionRange(start + char.length, start + char.length);
    });
  });

  // Tìm kiếm & lọc từ vựng
  document.getElementById("search-input").addEventListener("input", renderVocabList);
  document.getElementById("filter-topic").addEventListener("change", renderVocabList);
  document.getElementById("filter-status").addEventListener("change", renderVocabList);

  // Hồ sơ người học (Profile switcher)
  document.getElementById("profile-select").addEventListener("change", (e) => {
    switchProfile(e.target.value);
  });
  document.getElementById("btn-profile-add").addEventListener("click", createNewProfile);
  document.getElementById("btn-profile-rename").addEventListener("click", renameCurrentProfile);
  document.getElementById("btn-profile-delete").addEventListener("click", deleteCurrentProfile);

  // Sao lưu / Khôi phục JSON & Reset
  document.getElementById("btn-export").addEventListener("click", exportJson);
  document.getElementById("input-import").addEventListener("change", (e) => {
    importJson(e.target.files[0]);
    e.target.value = "";
  });
  document.getElementById("btn-reset-progress").addEventListener("click", resetProgressOnly);
  document.getElementById("btn-reset-empty").addEventListener("click", resetClearAllWords);

  // Sự kiện trên danh sách thẻ từ vựng (Event Delegation)
  document.getElementById("vocab-grid").addEventListener("click", (e) => {
    const smartSpeakBtn = e.target.closest("button[data-vocab-smart-speak]");
    if (smartSpeakBtn) {
      speakChinese(smartSpeakBtn.dataset.vocabSmartSpeak);
      return;
    }
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const card = btn.closest(".word-card");
    const id = card?.dataset.id;
    const word = words.find((w) => w.id === id);
    if (!word) return;

    const action = btn.dataset.action;
    if (action === "speak") speakChinese(word.hanzi);
    if (action === "speak-slow") speakChinese(word.hanzi, 0.58);
    if (action === "speak-example") speakChinese(word.exampleZh);
    if (action === "edit") startEditWord(id);
    if (action === "set-status") {
      const newStatus = btn.dataset.status;
      if (["unlearned", "learned", "mastered"].includes(newStatus)) {
        setWordStatusWithSrs(word, newStatus, true);
        renderVocabList();
        showToast(`"${word.hanzi}" → ${STATUS_LABELS[newStatus]}`);
      }
    }
    if (action === "delete") {
      if (confirm(`Bạn có chắc muốn xóa từ "${word.hanzi}"?`)) {
        words = words.filter((w) => w.id !== id);
        saveWords();
        renderVocabList();
        showToast("Đã xóa từ vựng.");
      }
    }
  });

  // Flashcard controls (kèm vuốt trái/phải đổi thẻ trên điện thoại)
  const flashcardEl = document.getElementById("flashcard");
  let fcTouchStartX = 0;
  let fcTouchStartY = 0;
  let fcSwipedRecently = false;

  flashcardEl.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches.length) return;
      fcTouchStartX = e.touches[0].clientX;
      fcTouchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  flashcardEl.addEventListener(
    "touchend",
    (e) => {
      if (!e.changedTouches.length || !fcDeck.length) return;
      const dx = e.changedTouches[0].clientX - fcTouchStartX;
      const dy = e.changedTouches[0].clientY - fcTouchStartY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        fcSwipedRecently = true;
        setTimeout(() => {
          fcSwipedRecently = false;
        }, 300);
        if (dx < 0) {
          fcIndex = (fcIndex + 1) % fcDeck.length;
        } else {
          fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
        }
        renderFlashcard();
      }
    },
    { passive: true }
  );

  flashcardEl.addEventListener("click", (e) => {
    if (fcSwipedRecently || e.target.closest("button")) return; // Không lật khi vừa vuốt hoặc bấm nút nghe
    flashcardEl.classList.toggle("flipped");
  });

  document.getElementById("btn-fc-speak").addEventListener("click", (e) => {
    e.stopPropagation();
    if (fcDeck[fcIndex]) speakChinese(fcDeck[fcIndex].hanzi);
  });
  document.getElementById("btn-fc-speak-slow").addEventListener("click", (e) => {
    e.stopPropagation();
    if (fcDeck[fcIndex]) speakChinese(fcDeck[fcIndex].hanzi, 0.58);
  });
  document.getElementById("btn-fc-speak-example").addEventListener("click", (e) => {
    e.stopPropagation();
    const activeZh = document.getElementById("fc-example-box").dataset.activeZh;
    if (activeZh) {
      speakChinese(activeZh);
    } else if (fcDeck[fcIndex]) {
      speakChinese(fcDeck[fcIndex].exampleZh);
    }
  });

  document.getElementById("fc-filter").addEventListener("change", () => buildFlashcardDeck(false));
  document.getElementById("fc-show-pinyin").addEventListener("change", renderFlashcard);
  document.getElementById("btn-fc-shuffle").addEventListener("click", () => {
    buildFlashcardDeck(true);
    showToast("Đã trộn ngẫu nhiên bộ thẻ!");
  });
  document.getElementById("btn-fc-prev").addEventListener("click", () => {
    if (!fcDeck.length) return;
    fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
    renderFlashcard();
  });
  document.getElementById("btn-fc-next").addEventListener("click", () => {
    if (!fcDeck.length) return;
    fcIndex = (fcIndex + 1) % fcDeck.length;
    renderFlashcard();
  });
  document.getElementById("btn-fc-unlearned").addEventListener("click", () => gradeCurrentFlashcard("unlearned"));
  document.getElementById("btn-fc-learned").addEventListener("click", () => gradeCurrentFlashcard("learned"));
  document.getElementById("btn-fc-mastered").addEventListener("click", () => gradeCurrentFlashcard("mastered"));

  // Typing controls (Nhìn từ viết Pinyin / Nghĩa)
  document.getElementById("type-mode").addEventListener("change", () => nextTypingQuestion(true));
  document.getElementById("type-filter").addEventListener("change", () => nextTypingQuestion(true));
  document.getElementById("btn-type-reset").addEventListener("click", resetTyping);
  document.getElementById("type-form").addEventListener("submit", handleTypingSubmit);
  document.getElementById("btn-type-next").addEventListener("click", () => nextTypingQuestion(false));
  document.getElementById("btn-type-hint-audio").addEventListener("click", () => {
    if (typingState.currentWord) speakChinese(typingState.currentWord.hanzi);
  });
  document.getElementById("btn-type-skip").addEventListener("click", () => {
    if (typingState.currentWord && !typingState.checked) {
      showTypingResult(false, true);
    }
  });
  document.getElementById("type-quick-status").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-set-status]");
    if (!btn || !typingState.currentWord) return;
    const newStatus = btn.dataset.setStatus;
    const target = words.find((w) => w.id === typingState.currentWord.id);
    if (target) {
      setWordStatusWithSrs(target, newStatus, true);
      typingState.currentWord.status = newStatus;
      updateTypingQuickStatusButtons(newStatus);
      showToast(`Đã đánh dấu "${target.hanzi}": ${STATUS_LABELS[newStatus]}`);
    }
  });

  // Phím Enter chuyển câu tiếp theo ở tab luyện viết khi đã chấm xong
  document.addEventListener("keydown", (e) => {
    if (activeTab === "typing" && typingState.checked && e.key === "Enter") {
      if (document.activeElement.tagName !== "BUTTON") {
        e.preventDefault();
        nextTypingQuestion(false);
      }
    }
  });

  // Phím tắt cho Flashcard (Space để lật, mũi tên trái/phải để chuyển thẻ)
  document.addEventListener("keydown", (e) => {
    if (activeTab !== "flashcard" || !fcDeck.length) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

    if (e.code === "Space") {
      e.preventDefault();
      flashcardEl.classList.toggle("flipped");
    } else if (e.code === "ArrowRight") {
      fcIndex = (fcIndex + 1) % fcDeck.length;
      renderFlashcard();
    } else if (e.code === "ArrowLeft") {
      fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
      renderFlashcard();
    }
  });

  // Matching controls
  document.getElementById("match-count").addEventListener("change", startMatchingGame);
  document.getElementById("match-show-pinyin").addEventListener("change", startMatchingGame);
  document.getElementById("btn-match-restart").addEventListener("click", startMatchingGame);
  document.getElementById("btn-match-play-again").addEventListener("click", startMatchingGame);
  document.getElementById("match-board").addEventListener("click", (e) => {
    const tile = e.target.closest(".match-tile");
    if (tile) handleMatchTileClick(tile);
  });

  // Tab Tìm kiếm & Tra từ điển
  document.getElementById("dict-search-input").addEventListener("input", () => {
    dictDisplayLimit = 60;
    renderDictionarySearch();
  });
  document.getElementById("dict-scope").addEventListener("change", () => {
    dictDisplayLimit = 60;
    renderDictionarySearch();
  });
  document.getElementById("dict-topic-filter").addEventListener("change", () => {
    dictDisplayLimit = 60;
    renderDictionarySearch();
  });
  document.getElementById("btn-dict-clear").addEventListener("click", () => {
    const input = document.getElementById("dict-search-input");
    input.value = "";
    dictDisplayLimit = 60;
    input.focus();
    renderDictionarySearch();
  });
  document.getElementById("btn-dict-quick-add").addEventListener("click", quickAddSearchTermToForm);
  document.getElementById("dict-results-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-dict-action]");
    if (!btn) return;
    const action = btn.dataset.dictAction;
    if (action === "load-more") {
      dictDisplayLimit += 60;
      renderDictionarySearch();
      return;
    }
    const card = btn.closest(".word-card");

    if (action === "speak") speakChinese(card?.dataset.hanzi || "");
    if (action === "speak-slow") speakChinese(card?.dataset.hanzi || "", 0.6);
    if (action === "speak-example") speakChinese(card?.dataset.example || "");
    if (action === "add-from-dict") addWordFromDictionary(parseInt(btn.dataset.index, 10));
    if (action === "edit-mine") {
      switchTab("vocab");
      startEditWord(btn.dataset.id);
    }
  });

  // Chọn giọng đọc & tốc độ đọc
  document.getElementById("voice-select").addEventListener("change", (e) => {
    const uri = e.target.value;
    const found = chineseVoices.find((v) => v.voiceURI === uri);
    if (found) {
      speechVoice = found;
      localStorage.setItem(VOICE_PREF_KEY, uri);
      speakChinese("你好");
    }
  });
  document.getElementById("voice-speed").addEventListener("change", (e) => {
    localStorage.setItem(SPEED_PREF_KEY, e.target.value);
  });

  // Quiz controls
  document.getElementById("quiz-mode").addEventListener("change", nextQuizQuestion);
  document.getElementById("btn-quiz-reset").addEventListener("click", resetQuiz);
  document.getElementById("btn-quiz-next").addEventListener("click", nextQuizQuestion);
  document.getElementById("quiz-options").addEventListener("click", (e) => {
    const opt = e.target.closest(".quiz-opt");
    if (opt) handleQuizAnswer(opt);
  });
}

// ---------- KHỞI CHẠY ỨNG DỤNG ----------
renderProfileSelector();
initSpeech();
updateStats();
updateStreakUI();
populateTopicFilter();
populateDictTopicFilter();
renderVocabList();
bindEvents();
