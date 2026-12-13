import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Popover } from "../../components/Popover";
import { timeAgo } from "../../lib/format";
import { apiRequest, BACKGROUND } from "../../services/api/client";

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const UNREAD_KEY = ["notifications", "unread"] as const;
const LIST_KEY = ["notifications", "list"] as const;
/** How often the badge is refreshed while the tab is in view. A hidden tab does not ask at all. */
export const UNREAD_POLL_MS = 60_000;

/** The bell. The badge is one small count that refreshes once a minute. The list loads only when opened. */
export function NotificationMenu() {
  const unread = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: () => apiRequest<{ count: number }>("/notifications/unread-count", { headers: BACKGROUND }),
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
  });
  const count = unread.data?.data?.count ?? 0;

  return (
    <Popover
      label="Notifications"
      panelClassName="w-[min(24rem,calc(100vw-1.5rem))]"
      renderTrigger={({ ref, ...triggerProps }) => (
        <button
          {...triggerProps}
          ref={ref}
          type="button"
          aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
          className="relative flex h-10 w-10 items-center justify-center rounded-control text-neutral hover:bg-cloud hover:text-ink"
        >
          <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
          {count > 0 ? (
            <span
              aria-hidden="true"
              className="absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-semibold text-white"
            >
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </button>
      )}
    >
      {(close) => <NotificationList close={close} />}
    </Popover>
  );
}

function NotificationList({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: LIST_KEY, queryFn: () => apiRequest<NotificationItem[]>("/notifications") });
  const refresh = async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey: UNREAD_KEY }), queryClient.invalidateQueries({ queryKey: LIST_KEY })]);
  };
  const markRead = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => apiRequest("/notifications/read-all", { method: "POST" }),
    onSuccess: refresh,
  });

  const items = list.data?.data ?? [];
  const anyUnread = items.some((item) => !item.readAt);

  function open(item: NotificationItem) {
    if (!item.readAt) markRead.mutate(item.id);
    close();
    if (item.link) navigate(item.link);
  }

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <p className="text-[13px] font-semibold">Notifications</p>
        <button
          type="button"
          disabled={!anyUnread || markAll.isPending}
          className="text-[12px] font-medium text-primary hover:underline disabled:text-neutral disabled:no-underline"
          onClick={() => markAll.mutate()}
        >
          Mark all as read
        </button>
      </div>
      {list.isPending ? <p className="px-3 py-4 text-[13px] text-neutral">Loading notifications.</p> : null}
      {list.isError ? <p role="alert" className="px-3 py-4 text-[13px] text-danger-ink">Notifications could not be loaded.</p> : null}
      {list.isSuccess && items.length === 0 ? <p className="px-3 py-4 text-[13px] text-neutral">You are all caught up.</p> : null}
      <ul className="max-h-96 overflow-y-auto">
        {items.map((item) => (
          <li key={item.id} className="border-line not-first:border-t">
            <button
              type="button"
              className="flex w-full items-start gap-2 px-3 py-2 text-left text-[13px] hover:bg-cloud"
              onClick={() => open(item)}
            >
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-primary"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block ${item.readAt ? "" : "font-semibold"}`}>
                  {item.title}
                  {item.readAt ? null : <span className="sr-only"> (unread)</span>}
                </span>
                <span className="block text-neutral">{item.body}</span>
                <span className="mt-0.5 block text-[12px] text-neutral">{timeAgo(item.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-3 py-2">
        <button
          type="button"
          className="text-[12px] font-medium text-primary hover:underline"
          onClick={() => {
            close();
            navigate("/profile");
          }}
        >
          Notification preferences
        </button>
      </div>
    </div>
  );
}
