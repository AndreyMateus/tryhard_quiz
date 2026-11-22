export type SystemNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
};

export type NotificationListResponse = {
  notifications: SystemNotification[];
  unreadCount: number;
};
