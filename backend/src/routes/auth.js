const express = require("express");
const { authenticate } = require("../middleware/auth");
const { readDb, writeDb, createId, appendAuditLog } = require("../data/store");
const { hashPassword, comparePassword, signToken, sanitizeUser } = require("../utils/auth");
const { DEPARTMENTS, ROLES } = require("../utils/catalogs");
const { PUBLIC_SITE_URL } = require("../utils/config");
const { isEmailEnabled, sendEmail } = require("../utils/mailer");
const {
  RESET_TOKEN_TTL_MINUTES,
  clearResetToken,
  createResetToken,
  findUserByResetToken,
} = require("../utils/passwordReset");

const router = express.Router();

function auditFailedLogin({ req, identifier, user, reason }) {
  appendAuditLog({
    userId: user?.id || "anonymous",
    action: "Неуспешная попытка входа",
    entityType: "auth",
    entityId: user?.id || identifier || "anonymous",
    req,
    metadata: {
      identifier: identifier || "",
      reason,
    },
  });
}

router.get("/me", authenticate, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.post("/register", async (req, res) => {
  const {
    fullName,
    email,
    phone,
    position,
    departmentId,
    roleCode,
    username,
    password,
    confirmPassword,
  } = req.body;

  if (
    !fullName ||
    !email ||
    !phone ||
    !position ||
    !departmentId ||
    !roleCode ||
    !username ||
    !password ||
    !confirmPassword
  ) {
    return res.status(400).json({ message: "Бардык милдеттүү талааларды толтуруңуз." });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ message: "Сырсөздөр дал келбейт." });
  }

  if (String(password).length < 8) {
    return res.status(400).json({ message: "Сырсөз кеминде 8 белгиден турушу керек." });
  }

  const normalizedRoleCode = String(roleCode || "").trim();
  const normalizedDepartmentId = String(departmentId || "").trim();
  const allowedSelfRegistrationRoles = ROLES.map((role) => role.code).filter(
    (code) => !["ADMIN", "DIRECTOR"].includes(code)
  );

  if (!allowedSelfRegistrationRoles.includes(normalizedRoleCode)) {
    return res.status(400).json({ message: "Катталуу үчүн кызматкердин туура ролун тандаңыз." });
  }

  if (!DEPARTMENTS.some((department) => department.id === normalizedDepartmentId)) {
    return res.status(400).json({ message: "Туура бөлүмдү тандаңыз." });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedUsername = String(username).trim();
  const normalizedFullName = String(fullName).trim();
  const normalizedPhone = String(phone).trim();
  const normalizedPosition = String(position).trim();

  if (!normalizedFullName || !normalizedEmail || !normalizedPhone || !normalizedPosition || !normalizedUsername) {
    return res.status(400).json({ message: "Бардык милдеттүү талааларды толтуруңуз." });
  }

  const db = readDb();
  const duplicateUser = db.users.find(
    (user) =>
      user.username.toLowerCase() === normalizedUsername.toLowerCase() ||
      user.email.toLowerCase() === normalizedEmail
  );

  if (duplicateUser) {
    return res.status(409).json({ message: "Логин же email мурунтан колдонулууда." });
  }

  const createdAt = new Date().toISOString();
  const user = {
    id: createId("user"),
    fullName: normalizedFullName,
    email: normalizedEmail,
    phone: normalizedPhone,
    position: normalizedPosition,
    departmentId: normalizedDepartmentId,
    roleCode: normalizedRoleCode,
    username: normalizedUsername,
    passwordHash: await hashPassword(password),
    status: "pending",
    createdAt,
  };

  db.users.unshift(user);

  // Accounts are approved on the admin page, which only administrators can open.
  const approvers = db.users.filter((item) => item.roleCode === "ADMIN");
  approvers.forEach((item) => {
    db.notifications.unshift({
      id: createId("notif"),
      userId: item.id,
      title: "Жаңы катталуу",
      text: `${fullName} аккаунт ырастоону күтүп жатат.`,
      targetPath: "/admin",
      isRead: false,
      createdAt,
    });
  });

  writeDb(db);
  appendAuditLog({
    userId: user.id,
    action: "Катталуу арызы түзүлдү",
    entityType: "user",
    entityId: user.id,
    req,
  });

  return res.status(201).json({
    message: "Катталуу арызы администраторго жөнөтүлдү.",
    user: sanitizeUser(user),
  });
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body;
  const identifier = String(username || "").trim().toLowerCase();

  if (!identifier || !password) {
    auditFailedLogin({
      req,
      identifier,
      reason: "missing_credentials",
    });
    return res.status(400).json({ message: "Логин/email жана сырсөздү жазыңыз." });
  }

  const db = readDb();
  const user = db.users.find(
    (item) => item.username.toLowerCase() === identifier || item.email.toLowerCase() === identifier
  );

  if (!user) {
    auditFailedLogin({
      req,
      identifier,
      reason: "user_not_found",
    });
    return res.status(401).json({ message: "Логин же сырсөз туура эмес." });
  }

  const isValid = await comparePassword(String(password), user.passwordHash);
  if (!isValid) {
    auditFailedLogin({
      req,
      identifier,
      user,
      reason: "invalid_password",
    });
    return res.status(401).json({ message: "Логин же сырсөз туура эмес." });
  }

  // The account status is revealed only to someone who knows the password.
  if (user.status !== "active") {
    auditFailedLogin({
      req,
      identifier,
      user,
      reason: `status_${user.status}`,
    });
    return res.status(403).json({ message: "Аккаунт али ырастала элек же бөгөттөлгөн." });
  }

  appendAuditLog({
    userId: user.id,
    action: "Тутумга кирди",
    entityType: "auth",
    entityId: user.id,
    req,
  });

  return res.json({
    token: signToken(user),
    user: sanitizeUser(user),
  });
});

router.post("/logout", authenticate, (req, res) => {
  appendAuditLog({
    userId: req.user.id,
    action: "Тутумдан чыкты",
    entityType: "auth",
    entityId: req.user.id,
    req,
  });

  res.json({ message: "Сеанс аяктады." });
});

function notifyAdminsAboutReset(userId) {
  const db = readDb();
  const user = db.users.find((item) => item.id === userId);
  if (!user) {
    return;
  }

  db.users
    .filter((item) => item.roleCode === "ADMIN" && item.status === "active")
    .forEach((admin) => {
      db.notifications.unshift({
        id: createId("notif"),
        userId: admin.id,
        title: "Сырсөздү калыбына келтирүү өтүнүчү",
        text: `${user.fullName} сырсөздү калыбына келтирүүнү сурады.`,
        targetPath: "/admin",
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    });
  writeDb(db);
}

async function emailResetLink(user, token) {
  // The token sits after "#", which browsers never send to servers, so it stays out of access logs.
  const link = `${PUBLIC_SITE_URL}/reset-password#${token}`;
  try {
    await sendEmail({
      to: user.email,
      subject: "EduFlow TRK: сырсөздү калыбына келтирүү / восстановление пароля",
      text: [
        `Саламатсызбы, ${user.fullName}!`,
        `Жаңы сырсөз коюу үчүн бул шилтемени ачыңыз (${RESET_TOKEN_TTL_MINUTES} мүнөт жарактуу, бир жолу колдонулат):`,
        link,
        "Эгер муну сиз сурабасаңыз, катка көңүл бурбаңыз: сырсөзүңүз өзгөрбөйт.",
        "",
        `Чтобы задать новый пароль, откройте ссылку выше (действует ${RESET_TOKEN_TTL_MINUTES} минут, одноразовая).`,
        "Если вы не запрашивали восстановление, просто проигнорируйте письмо.",
      ].join("\n"),
    });
  } catch (error) {
    console.error("[email] password reset failed:", error.message);
    notifyAdminsAboutReset(user.id);
  }
}

router.post("/forgot-password", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const db = readDb();
  const user = db.users.find((item) => item.status === "active" && item.email.toLowerCase() === email);

  if (user) {
    if (isEmailEnabled()) {
      const token = createResetToken(user);
      writeDb(db);
      // Not awaited: the response time must not reveal whether the email exists.
      emailResetLink(user, token).catch((error) => console.error("[email]", error.message));
    } else {
      notifyAdminsAboutReset(user.id);
    }
    appendAuditLog({
      userId: user.id,
      action: "Сырсөздү калыбына келтирүү суралды",
      entityType: "auth",
      entityId: user.id,
      req,
    });
  }

  res.json({
    message: isEmailEnabled()
      ? "Эгер бул email системада болсо, ага сырсөздү калыбына келтирүү шилтемеси жөнөтүлдү."
      : "Эгер email табылса, администраторго калыбына келтирүү боюнча билдирме жөнөтүлөт.",
  });
});

router.post("/reset-password", async (req, res) => {
  const newPassword = String(req.body.newPassword || "");

  if (newPassword.length < 8) {
    return res.status(400).json({ message: "Сырсөз кеминде 8 белгиден турушу керек." });
  }

  if (newPassword !== String(req.body.confirmPassword || "")) {
    return res.status(400).json({ message: "Сырсөздөр дал келбейт." });
  }

  // Hashed first: from finding the token to deleting it nothing else runs, so it works only once.
  const passwordHash = await hashPassword(newPassword);
  const db = readDb();
  const user = findUserByResetToken(db.users, req.body.token);
  if (!user) {
    return res.status(400).json({ message: "Шилтеме жараксыз же мөөнөтү өтүп кеткен. Жаңы шилтеме сураңыз." });
  }

  user.passwordHash = passwordHash;
  user.passwordChangedAt = new Date().toISOString();
  clearResetToken(user);
  writeDb(db);
  appendAuditLog({
    userId: user.id,
    action: "Сырсөз email аркылуу калыбына келтирилди",
    entityType: "auth",
    entityId: user.id,
    req,
  });

  return res.json({ message: "Жаңы сырсөз сакталды. Эми системага кире аласыз." });
});

module.exports = router;
