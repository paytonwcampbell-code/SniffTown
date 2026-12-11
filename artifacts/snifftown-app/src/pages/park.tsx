import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  getGetParkPackDetailQueryKey,
  getListParkPackModerationReportsQueryKey,
  getListParksQueryKey,
  useCreateParkPackPost,
  useDeleteParkPackPost,
  useGetCurrentUser,
  useGetParkPackDetail,
  useListParkPackModerationReports,
  useModerateParkPackPostReport,
  useReportParkPackPost,
  useUpdateParkPackMembership,
  type ParkPackPost,
  type ParkPackPostReportInputReason,
} from "@workspace/api-client-react";
import { ArrowLeft, Flag, Loader2, MapPin, MessageSquare, Shield, Trash2, Users } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

const POST_LIMIT = 280;
const REPORT_REASONS: { value: ParkPackPostReportInputReason; label: string }[] = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment" },
  { value: "unsafe", label: "Unsafe" },
  { value: "other", label: "Something else" },
];

const initials = (name?: string | null) => (name ? name.substring(0, 2).toUpperCase() : "?");

function errorStatus(error: unknown) {
  return typeof error === "object" && error !== null && "status" in error && typeof error.status === "number"
    ? error.status
    : null;
}

export function errorMessage(error: unknown, fallback: string) {
  const data = (error as { data?: { error?: unknown } } | null)?.data;
  if (typeof data?.error === "string") return data.error;
  if (!(error instanceof Error) || !error.message) return fallback;
  return error.message.replace(/^HTTP \d+(?: [^:]*)?:\s*/, "");
}

function timeAgo(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

function PostCard({
  post,
  onDelete,
  onReport,
  deleting,
  reported,
}: {
  post: ParkPackPost;
  onDelete: () => void;
  onReport: () => void;
  deleting: boolean;
  reported: boolean;
}) {
  return (
    <Card className="border-border/60" data-testid="park-post">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Avatar className="h-10 w-10">
            {post.dogPhotoUrl && <AvatarImage src={post.dogPhotoUrl} alt={post.dogName ?? ""} />}
            <AvatarFallback>{initials(post.dogName ?? post.authorDisplayName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold">{post.authorDisplayName}</span>
              {post.dogName && (
                post.dogId ? (
                  <Link href={`/dogs/${post.dogId}`} className="text-sm text-primary hover:underline">with {post.dogName}</Link>
                ) : (
                  <span className="text-sm text-muted-foreground">with {post.dogName}</span>
                )
              )}
              <span className="text-xs text-muted-foreground">{timeAgo(post.createdAt)}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{post.content}</p>
          </div>
          {post.isMine ? (
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Delete post" disabled={deleting} onClick={onDelete}>
              <Trash2 className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={reported ? "Reported" : "Report post"} disabled={reported} onClick={onReport}>
              <Flag className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function ParkPackPage({ params }: { params: { parkId: string } }) {
  const parkId = params.parkId;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: user } = useGetCurrentUser();
  const detail = useGetParkPackDetail(parkId);
  const park = detail.data;
  const isSignedIn = Boolean(user?.id);
  const isMember = Boolean(park?.isMember);

  const moderation = useListParkPackModerationReports(parkId, {
    query: {
      queryKey: getListParkPackModerationReportsQueryKey(parkId),
      enabled: isSignedIn && isMember,
      retry: false,
    },
  });
  const canModerate = isMember && (Boolean(park?.isCreator) || moderation.isSuccess);

  const [draft, setDraft] = useState("");
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ParkPackPostReportInputReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getGetParkPackDetailQueryKey(parkId) });
    queryClient.invalidateQueries({ queryKey: getListParksQueryKey() });
  };

  const membership = useUpdateParkPackMembership({
    mutation: {
      onSuccess: (result) => {
        toast({ title: result.isMember ? `Welcome to the ${park?.name ?? "park"} Pack!` : "You left this pack" });
        refresh();
      },
      onError: (error) => toast({ title: "Couldn’t update your pack", description: errorMessage(error, "Please try again."), variant: "destructive" }),
    },
  });
  const createPost = useCreateParkPackPost({
    mutation: {
      onSuccess: () => { setDraft(""); refresh(); },
      onError: (error) => toast({ title: "Couldn’t post", description: errorMessage(error, "Please try again."), variant: "destructive" }),
    },
  });
  const deletePost = useDeleteParkPackPost({
    mutation: {
      onSuccess: () => refresh(),
      onError: (error) => toast({ title: "Couldn’t delete that post", description: errorMessage(error, "Please try again."), variant: "destructive" }),
    },
  });
  const reportPost = useReportParkPackPost();
  const moderate = useModerateParkPackPostReport({
    mutation: {
      onSuccess: (result) => {
        toast({ title: result.action === "hide" ? "Post hidden" : "Report dismissed" });
        queryClient.invalidateQueries({ queryKey: getListParkPackModerationReportsQueryKey(parkId) });
        refresh();
      },
      onError: (error) => toast({ title: "Couldn’t update that report", description: errorMessage(error, "Please try again."), variant: "destructive" }),
    },
  });

  const submitReport = (postId: string) => {
    const details = reportDetails.trim();
    reportPost.mutate(
      { parkId, postId, data: { reason: reportReason, ...(details ? { details } : {}) } },
      {
        onSuccess: () => {
          setReportedIds((ids) => new Set(ids).add(postId));
          setReportingId(null);
          toast({ title: "Report sent", description: "The pack’s organizers will take a look. Thanks for keeping it friendly." });
        },
        onError: (error) => {
          if (errorStatus(error) === 409) {
            setReportedIds((ids) => new Set(ids).add(postId));
            setReportingId(null);
          }
          toast({ title: "Couldn’t send report", description: errorMessage(error, "Please try again."), variant: "destructive" });
        },
      },
    );
  };

  if (detail.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading pack…
      </div>
    );
  }

  if (!park) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold">We couldn’t find that pack</h1>
        <p className="mt-3 text-muted-foreground">It may have been removed. Browse the local packs instead.</p>
        <Button asChild className="mt-6 rounded-full"><Link href="/pack?tab=localpacks">See local packs</Link></Button>
      </div>
    );
  }

  const posts = park.posts ?? [];
  const members = park.members ?? [];
  const remaining = POST_LIMIT - draft.length;

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
        <Link href="/pack?tab=localpacks"><ArrowLeft className="mr-1 h-4 w-4" /> All local packs</Link>
      </Button>

      <Card className="border-border/60">
        <CardContent className="p-6">
          <div className="flex flex-wrap gap-2">
            {park.offLeash && <Badge variant="secondary">Off-leash area</Badge>}
            {park.communityCreated && <Badge variant="outline">Community-created</Badge>}
            {isMember && <Badge className="border-none">Joined</Badge>}
            {park.isCreator && <Badge variant="outline"><Shield className="mr-1 h-3 w-3" /> Organizer</Badge>}
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold">{park.name} Pack</h1>
          <p className="mt-2 flex items-center text-sm text-muted-foreground">
            <MapPin className="mr-1.5 h-4 w-4" /> {park.address || `${park.city}, ${park.state}`}
          </p>
          <p className="mt-1 flex items-center text-sm text-muted-foreground">
            <Users className="mr-1.5 h-4 w-4" /> {park.memberCount} {park.memberCount === 1 ? "member" : "members"}
          </p>
          <p className="mt-4 leading-relaxed text-foreground/80">
            {park.description || `Meet dogs and people who walk, play, and plan meetups around ${park.name}.`}
          </p>
          <div className="mt-5">
            {isSignedIn ? (
              <Button
                className="w-full rounded-full sm:w-auto"
                variant={isMember ? "outline" : "default"}
                disabled={membership.isPending}
                onClick={() => membership.mutate({ parkId, data: { action: isMember ? "leave" : "join" } })}
              >
                {membership.isPending ? "Updating..." : isMember ? "Leave pack" : "Join local pack"}
              </Button>
            ) : (
              <Button asChild className="w-full rounded-full sm:w-auto"><Link href="/auth">Sign in to join</Link></Button>
            )}
          </div>
        </CardContent>
      </Card>

      {!isMember ? (
        <Card className="mt-6 border-dashed border-border/60 bg-muted/30">
          <CardContent className="p-6 text-center">
            <MessageSquare className="mx-auto h-8 w-8 text-muted-foreground" />
            <h2 className="mt-3 font-display text-xl font-bold">Join to see the pack board</h2>
            <p className="mt-2 text-sm text-muted-foreground">Members see who comes here and can post meetups, park conditions, and questions.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {members.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold">Dogs in this pack</h2>
              <div className="mt-3 flex flex-wrap gap-3">
                {members.map((member) => (
                  <Link key={member.dogId} href={`/dogs/${member.dogId}`} className="flex items-center gap-2 rounded-full border border-border/60 bg-card py-1 pl-1 pr-3 text-sm hover:border-primary/40">
                    <Avatar className="h-8 w-8">
                      {member.dogPhotoUrl && <AvatarImage src={member.dogPhotoUrl} alt={member.dogName} />}
                      <AvatarFallback>{initials(member.dogName)}</AvatarFallback>
                    </Avatar>
                    {member.dogName}
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="mt-8">
            <h2 className="font-display text-xl font-bold">Pack board</h2>
            <Card className="mt-3 border-border/60">
              <CardContent className="p-4">
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, POST_LIMIT))}
                  placeholder="Heading to the park at 5? Share a meetup, a tip, or a question."
                  aria-label="Write a post"
                  className="min-h-[80px] resize-none"
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className={`text-xs ${remaining < 20 ? "text-destructive" : "text-muted-foreground"}`}>{remaining} left</span>
                  <Button
                    className="rounded-full"
                    disabled={!draft.trim() || createPost.isPending}
                    onClick={() => createPost.mutate({ parkId, data: { content: draft.trim() } })}
                  >
                    {createPost.isPending ? "Posting..." : "Post"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="mt-4 grid gap-3">
              {posts.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No posts yet. Say hi and get the pack going!</p>
              ) : (
                posts.map((post) => (
                  <div key={post.id}>
                    <PostCard
                      post={post}
                      deleting={deletePost.isPending}
                      reported={reportedIds.has(post.id)}
                      onDelete={() => {
                        if (window.confirm("Delete this post?")) deletePost.mutate({ parkId, postId: post.id });
                      }}
                      onReport={() => {
                        setReportingId(post.id);
                        setReportReason("spam");
                        setReportDetails("");
                      }}
                    />
                    {reportingId === post.id && (
                      <Card className="mt-2 border-primary/30 bg-muted/30">
                        <CardContent className="space-y-3 p-4">
                          <p className="text-sm font-semibold">Why are you reporting this post?</p>
                          <div className="flex flex-wrap gap-2">
                            {REPORT_REASONS.map((option) => (
                              <Button
                                key={option.value}
                                size="sm"
                                variant={reportReason === option.value ? "default" : "outline"}
                                className="rounded-full"
                                onClick={() => setReportReason(option.value)}
                              >
                                {option.label}
                              </Button>
                            ))}
                          </div>
                          <Textarea
                            value={reportDetails}
                            onChange={(e) => setReportDetails(e.target.value.slice(0, 500))}
                            placeholder="Anything else the organizers should know? (optional)"
                            className="min-h-[60px] resize-none"
                          />
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setReportingId(null)}>Cancel</Button>
                            <Button size="sm" disabled={reportPost.isPending} onClick={() => submitReport(post.id)}>
                              {reportPost.isPending ? "Sending..." : "Send report"}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {canModerate && (
            <section className="mt-10">
              <h2 className="flex items-center font-display text-xl font-bold"><Shield className="mr-2 h-5 w-5" /> Reported posts</h2>
              <p className="mt-1 text-sm text-muted-foreground">Only organizers and moderators see this. Reporters stay anonymous.</p>
              <div className="mt-3 grid gap-3">
                {moderation.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : (moderation.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing to review. Nice, friendly pack!</p>
                ) : (
                  (moderation.data ?? []).map((report) => (
                    <Card key={report.id} className="border-border/60">
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary" className="capitalize">{report.reason}</Badge>
                          <span>Post by {report.authorDisplayName}</span>
                          <span>· {timeAgo(report.createdAt)}</span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{report.postContent}</p>
                        {report.details && <p className="mt-2 text-xs italic text-muted-foreground">“{report.details}”</p>}
                        <div className="mt-3 flex justify-end gap-2">
                          <Button size="sm" variant="outline" disabled={moderate.isPending} onClick={() => moderate.mutate({ parkId, reportId: report.id, data: { action: "dismiss" } })}>Dismiss</Button>
                          <Button size="sm" variant="destructive" disabled={moderate.isPending} onClick={() => moderate.mutate({ parkId, reportId: report.id, data: { action: "hide" } })}>Hide post</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
