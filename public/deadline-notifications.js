self.addEventListener("push", event => {
  const { tag } = event.data ? event.data.json() : {};
  event.waitUntil(self.registration.showNotification("NTU Hub deadline reminder", {
    body: "You have a deadline today. Open My Semester to review it.",
    icon: "/icon-192.png",
    tag,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/my-semester#deadlines"));
});
