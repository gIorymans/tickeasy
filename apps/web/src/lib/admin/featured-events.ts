/** Why an event cannot be pinned as featured (TASK 16.2); the UI shows the matching message. */
export type FeaturedEventRejection = "notFound" | "alreadyFeatured" | "notPublished" | "cancelled" | "ended" | "salePaused";

export class FeaturedEventError extends Error {
  constructor(readonly reason: FeaturedEventRejection) {
    super(`Cannot feature event: ${reason}`);
    this.name = "FeaturedEventError";
  }
}
