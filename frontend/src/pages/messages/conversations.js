import { readableText } from "../requests/requestUtils";

export const GLOBAL_CHAT = "global";
const DEPARTMENT_PREFIX = "dept:";
// The server gives these subjects to messages sent without one; there is nothing to show then.
const DEFAULT_SUBJECTS = ["Жалпы чат", "Жеке кабар", "Топтук кабар"];

export const departmentChat = (departmentId) => `${DEPARTMENT_PREFIX}${departmentId}`;
export const chatDepartmentId = (key) => (key.startsWith(DEPARTMENT_PREFIX) ? key.slice(DEPARTMENT_PREFIX.length) : "");

/** A message to a department is shown to its author as one conversation and to a reader next to the author's others. */
function chatKey(message, userId) {
  if (message.audienceType === "global") return GLOBAL_CHAT;
  if (message.senderId !== userId) return message.senderId;
  return message.audienceType === "department" ? departmentChat(message.departmentId) : message.receiverId;
}

export function messageSubject(message) {
  const subject = readableText(message.subject, "");
  return DEFAULT_SUBJECTS.includes(subject) ? "" : subject;
}

/**
 * Groups the messages into conversations, the most recent first:
 * { key, partnerName, messages (oldest first), unread }.
 */
export function buildConversations(messages, userId) {
  const chats = new Map();
  // A message to a department is stored once for every recipient.
  const broadcasts = new Map();
  const ordered = [...messages].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  ordered.forEach((message) => {
    const key = chatKey(message, userId);
    const isOwn = message.senderId === userId;
    if (!chats.has(key)) {
      chats.set(key, { key, partnerName: "", messages: [], unread: 0 });
    }
    const chat = chats.get(key);

    if (chatDepartmentId(key)) {
      const broadcastKey = `${key}|${message.createdAt}|${message.text}`;
      const known = broadcasts.get(broadcastKey);
      if (known) {
        known.recipients += 1;
        known.readers += message.isRead ? 1 : 0;
        return;
      }
      const item = { ...message, isOwn, recipients: 1, readers: message.isRead ? 1 : 0 };
      broadcasts.set(broadcastKey, item);
      chat.messages.push(item);
      return;
    }

    chat.partnerName = isOwn ? message.receiverName : message.senderName;
    chat.messages.push({ ...message, isOwn });
    if (message.receiverId === userId && !message.isRead) {
      chat.unread += 1;
    }
  });

  return [...chats.values()].sort(
    (a, b) => new Date(b.messages.at(-1).createdAt) - new Date(a.messages.at(-1).createdAt)
  );
}
