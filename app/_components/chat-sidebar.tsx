"use client";

import { MenuIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { browserStorage, type ChatEntry, readChats, removeChat } from "@/lib/chat-index";
import { cn } from "@/lib/utils";

/** Broadcast so an open sidebar refreshes when a new chat is recorded elsewhere. */
export const CHATS_CHANGED_EVENT = "maths-engine:chats-changed";

export function notifyChatsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CHATS_CHANGED_EVENT));
}

export function ChatSidebar({ activeSessionId }: { readonly activeSessionId?: string }) {
  const [chats, setChats] = useState<readonly ChatEntry[]>([]);
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ChatEntry>();
  const [isDeleting, setDeleting] = useState(false);

  const refresh = useCallback(() => {
    setChats(readChats(browserStorage()));
  }, []);

  // Read after mount, never during render: the server has no localStorage, so
  // reading during render would produce markup the client cannot match.
  useEffect(() => {
    refresh();
    window.addEventListener(CHATS_CHANGED_EVENT, refresh);
    // Another tab writing the list should be reflected here too.
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHATS_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);

    try {
      // Retire the session server-side so it can take no further turns. This
      // does NOT erase the conversation: eve exposes no endpoint that deletes a
      // transcript, so the history remains server-side and only becomes
      // unreachable. The dialog wording below is deliberately honest about that.
      await fetch(`/eve/v1/session/${encodeURIComponent(pendingDelete.id)}/reset`, {
        body: JSON.stringify({ reason: "Removed by the user" }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
    } catch {
      // Retiring is best-effort. If the request fails the chat still leaves the
      // list, which is what the user asked for; leaving the row behind because
      // of a network error would be the more confusing outcome.
    }

    removeChat(browserStorage(), pendingDelete.id);

    // Check the URL as well as the prop. A chat started in this tab has its
    // path set by history.replaceState rather than a route change, so the page
    // component's sessionId stays undefined, and `agent.session` can be unset
    // after a failed turn — leaving activeSessionId empty for a chat that is
    // plainly the one on screen.
    const wasActive =
      pendingDelete.id === activeSessionId ||
      window.location.pathname === `/s/${encodeURIComponent(pendingDelete.id)}`;
    setDeleting(false);
    setPendingDelete(undefined);
    refresh();

    // Staying on a retired conversation would show a chat that can no longer
    // be continued, so move to a fresh one.
    if (wasActive) {
      window.location.assign("/s");
    }
  };

  const list = (
    <nav aria-label="Your chats" className="flex min-h-0 flex-1 flex-col">
      <div className="p-2">
        <Button
          className="w-full justify-start"
          onClick={() => window.location.assign("/s")}
          size="sm"
          type="button"
          variant="ghost"
        >
          <PlusIcon className="size-4" />
          New chat
        </Button>
      </div>

      {chats.length === 0 ? (
        <p className="px-4 py-2 text-muted-foreground text-xs">
          Your chats will appear here once you send a message.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {chats.map((chat) => {
            const isActive = chat.id === activeSessionId;
            return (
              <li className="group relative" key={chat.id}>
                <a
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "block truncate rounded-md py-2 pr-9 pl-2 text-sm",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                  )}
                  href={`/s/${encodeURIComponent(chat.id)}`}
                  title={chat.title}
                >
                  {chat.title}
                </a>
                <Button
                  aria-label={`Remove chat: ${chat.title}`}
                  className="absolute top-1.5 right-1 size-7 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                  onClick={() => setPendingDelete(chat)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );

  return (
    <>
      {/* Narrow screens: a button that opens the list as an overlay. */}
      <Button
        aria-label="Open chat list"
        className="pointer-events-auto fixed top-2 left-4 z-30 lg:hidden"
        onClick={() => setDrawerOpen(true)}
        size="icon"
        type="button"
        variant="ghost"
      >
        <MenuIcon className="size-4" />
      </Button>

      {isDrawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close chat list"
            className="absolute inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            type="button"
          />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col border-r bg-background">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="font-medium text-sm">Chats</span>
              <Button
                aria-label="Close chat list"
                onClick={() => setDrawerOpen(false)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <XIcon className="size-4" />
              </Button>
            </div>
            {list}
          </div>
        </div>
      ) : null}

      {/* Wide screens: always visible. */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-background lg:flex">
        <div className="px-3 py-3.5">
          <span className="font-medium text-sm">Chats</span>
        </div>
        {list}
      </aside>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setPendingDelete(undefined);
        }}
        open={pendingDelete !== undefined}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this chat?</DialogTitle>
            <DialogDescription>
              “{pendingDelete?.title}” will be removed from your list and retired, so it can no
              longer be continued. Its data is still retained by the hosting platform and is not
              erased. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              disabled={isDeleting}
              onClick={() => setPendingDelete(undefined)}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button
              disabled={isDeleting}
              onClick={() => void confirmDelete()}
              type="button"
              variant="destructive"
            >
              {isDeleting ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
