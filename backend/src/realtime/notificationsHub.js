const { EventEmitter } = require("events");

const notificationEvents = new EventEmitter();
notificationEvents.setMaxListeners(100);

function publishNotifications(notifications) {
  notifications
    .filter((notification) => notification?.id && notification?.userId)
    .forEach((notification) => notificationEvents.emit("notification:new", notification));
}

function onNewNotification(listener) {
  notificationEvents.on("notification:new", listener);
  return () => notificationEvents.off("notification:new", listener);
}

/** Tells the author of messages that they were read. */
function publishMessagesRead(authorId, readerId) {
  notificationEvents.emit("messages:read", { authorId, readerId });
}

function onMessagesRead(listener) {
  notificationEvents.on("messages:read", listener);
  return () => notificationEvents.off("messages:read", listener);
}

module.exports = {
  onMessagesRead,
  onNewNotification,
  publishMessagesRead,
  publishNotifications,
};
