"use client";

import type { UserContent } from "ai";
import { useEveAgent } from "eve/react";
import { AlertCircleIcon, BrainIcon, PlusIcon, SquareIcon } from "lucide-react";
import { useRef, useState } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { browserStorage, recordChat, titleFromMessage } from "@/lib/chat-index";
import { friendlyError } from "@/lib/friendly-error";
import { cn } from "@/lib/utils";
import { AgentMessage } from "./agent-message";
import { ChatSidebar, notifyChatsChanged } from "./chat-sidebar";

const AGENT_NAME = "maths-engine";

export function AgentChat({
  sessionId,
  sessionless = false,
}: {
  readonly sessionId?: string;
  readonly sessionless?: boolean;
}) {
  const [cancellationError, setCancellationError] = useState<unknown>();

  // The opening message becomes the chat's title, but the session it belongs to
  // does not exist until that message is sent — so hold the text until
  // onSessionChange hands us an id to file it under.
  const openingMessage = useRef<string | undefined>(undefined);

  const agent = useEveAgent({
    initialSession:
      sessionId === undefined
        ? undefined
        : {
            sessionId,
            streamIndex: 0,
          },
    resume: sessionId !== undefined,
    onSessionChange(session) {
      if (sessionId === undefined && session !== undefined) {
        // Next patches window.history to navigate, which would detach the active stream.
        History.prototype.replaceState.call(
          window.history,
          window.history.state,
          "",
          `/s/${encodeURIComponent(session.sessionId)}`,
        );

        // Only chats started here are indexed. Opening someone else's shared
        // link does not silently add it to your list.
        recordChat(browserStorage(), {
          id: session.sessionId,
          startedAt: Date.now(),
          title: titleFromMessage(openingMessage.current ?? ""),
        });
        notifyChatsChanged();
      }
    },
  });

  const isBusy = agent.status === "submitted" || agent.status === "streaming";
  const isRestoring = sessionId !== undefined && agent.events.length === 0 && isBusy;
  const isEmpty = agent.data.messages.length === 0;
  const lastMessage = agent.data.messages.at(-1);
  const isPendingAssistantShell =
    lastMessage?.role === "assistant" &&
    lastMessage.parts.every((part) => part.type === "step-start");
  const showPendingThinking =
    isBusy &&
    (agent.status === "submitted" || lastMessage?.role !== "assistant" || isPendingAssistantShell);
  const turnFailure = isBusy ? undefined : getLatestTurnFailure(agent.events);
  // Every path goes through friendlyError, so no raw runtime text can reach the
  // page. The underlying detail is logged for whoever is debugging.
  const rawError = cancellationError ?? agent.error ?? turnFailure;
  const errorMessage = rawError === undefined ? undefined : toUserFacingError(rawError);
  const hasConversationContent = sessionless || !isEmpty || errorMessage !== undefined;
  const showConversationLayout = isRestoring || hasConversationContent;
  const activeSessionId = sessionId ?? agent.session?.sessionId;

  const requestCancellation = () => {
    setCancellationError(undefined);
    void agent.cancel().catch((error: unknown) => {
      setCancellationError(error);
    });
  };

  const handleSubmit = async (message: PromptInputMessage) => {
    const text = message.text.trim();
    if ((text.length === 0 && message.files.length === 0) || isRestoring) return;

    setCancellationError(undefined);
    if (openingMessage.current === undefined) {
      openingMessage.current = text;
    }
    const options = isBusy ? { turnPolicy: "steer" as const } : undefined;

    if (message.files.length === 0) {
      await agent.send(text, options);
      return;
    }

    const parts: UserContent = [];
    if (text.length > 0) {
      parts.push({ text, type: "text" });
    }
    for (const file of message.files) {
      parts.push({
        data: file.url,
        filename: file.filename,
        mediaType: file.mediaType,
        type: "file",
      });
    }

    await agent.send(parts, options);
  };

  const composer = (
    <PromptInput onSubmit={handleSubmit}>
      <PromptInputTextarea disabled={isRestoring} placeholder="Send a message…" />
      {isBusy && !isRestoring ? (
        <PromptInputButton
          aria-label="Stop"
          className="absolute right-12 bottom-2.5 rounded-full"
          onClick={requestCancellation}
          variant="default"
        >
          <SquareIcon className="size-3 fill-current" />
        </PromptInputButton>
      ) : null}
      <PromptInputSubmit disabled={isRestoring} status={isBusy ? undefined : agent.status} />
    </PromptInput>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <ChatSidebar activeSessionId={activeSessionId} />

      {/*
        `relative` matters: the header and composer below are positioned against
        this element rather than the viewport, so they centre on the conversation
        instead of being pushed off-centre by the sidebar.
      */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
      {showConversationLayout ? (
        <ChatHeader canStartNewChat={activeSessionId !== undefined} />
      ) : null}

      {showConversationLayout ? (
        <Conversation
          className="min-h-0 flex-1"
          initial={sessionId === undefined ? undefined : false}
          resize={activeSessionId === undefined ? "smooth" : "instant"}
          scrollRestorationKey={
            isEmpty || activeSessionId === undefined
              ? undefined
              : `eve:web-chat-scroll:${activeSessionId}`
          }
        >
          <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 pt-20 pb-36 sm:px-6">
            {agent.data.messages.map((message, index) =>
              showPendingThinking &&
              isPendingAssistantShell &&
              message.id === lastMessage.id ? null : (
                <AgentMessage
                  canRespond={!isBusy}
                  isStreaming={
                    agent.status === "streaming" && index === agent.data.messages.length - 1
                  }
                  key={message.id}
                  message={message}
                  onInputResponses={(inputResponses) => {
                    setCancellationError(undefined);
                    return agent.respond(inputResponses);
                  }}
                />
              ),
            )}
            {showPendingThinking ? <PendingThinking /> : null}
            {errorMessage ? <ErrorMessage message={errorMessage} /> : null}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      ) : null}

      <div
        className={cn(
          "mx-auto w-full px-4 sm:px-6",
          showConversationLayout
            ? "absolute bottom-0 left-1/2 z-20 max-w-3xl -translate-x-1/2 bg-gradient-to-t from-background via-background to-transparent pt-4 pb-6"
            : "flex max-w-xl flex-1 flex-col items-center justify-center gap-8 pb-[10vh]",
        )}
      >
        {showConversationLayout ? null : (
          <div className="flex flex-col items-center gap-3 text-center">
            <h1 className="font-medium text-5xl tracking-tighter">{AGENT_NAME}</h1>
            <p className="max-w-lg text-balance text-muted-foreground text-sm">
              A maths tutor that explains the method. Every number comes from a tool it calls, never
              from memory.
            </p>
          </div>
        )}
        <div className="w-full">{composer}</div>
      </div>
      </main>
    </div>
  );
}

function ErrorMessage({ message }: { readonly message: string }) {
  return (
    <Message className="max-w-full" from="assistant">
      <MessageContent>
        <div
          className="flex w-full items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm"
          role="alert"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          {/*
            One line, no heading. The message is already a complete sentence, so
            a bold "Request failed" above it just said the same thing twice.
          */}
          <p className="text-muted-foreground">{message}</p>
        </div>
      </MessageContent>
    </Message>
  );
}

function ChatHeader({ canStartNewChat }: { readonly canStartNewChat: boolean }) {
  return (
    <header className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-14">
      <div className="relative mx-auto flex h-full w-full max-w-3xl items-center justify-center bg-background px-24">
        <span className="truncate text-muted-foreground text-sm">{AGENT_NAME}</span>
        {canStartNewChat ? (
          <Button
            // Hidden on wide screens, where the sidebar already offers this.
            aria-label="Start a new chat"
            className="pointer-events-auto absolute top-2 right-6 lg:hidden"
            onClick={() => window.location.assign("/s")}
            size="sm"
            type="button"
            variant="ghost"
          >
            <PlusIcon className="size-4" />
            <span className="hidden sm:inline">New chat</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}

function PendingThinking() {
  return (
    <Message aria-live="polite" from="assistant">
      <MessageContent>
        <div className="mb-4 flex w-full items-center gap-2 text-muted-foreground text-sm">
          <BrainIcon className="size-4" />
          <Shimmer duration={1}>Thinking</Shimmer>
        </div>
      </MessageContent>
    </Message>
  );
}

/**
 * The single point where a failure becomes text on the page. The underlying
 * code and message go to the console so a developer can still diagnose it;
 * the student sees one plain sentence.
 */
function toUserFacingError(error: unknown): string {
  const { detail, text } = friendlyError(error);
  if (detail !== undefined) {
    console.error(`[maths-engine] ${detail}`);
  }
  return text;
}

function getLatestTurnFailure(
  events: ReturnType<typeof useEveAgent>["events"],
): { readonly code: string; readonly message: string } | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];

    if (event.type === "turn.failed") {
      // Handed on whole rather than turned into a sentence here, so that every
      // failure is phrased in one place.
      return { code: event.data.code, message: event.data.message };
    }

    if (event.type === "turn.completed" || event.type === "turn.cancelled") {
      return undefined;
    }

    if (event.type === "message.received") {
      return undefined;
    }
  }

  return undefined;
}
