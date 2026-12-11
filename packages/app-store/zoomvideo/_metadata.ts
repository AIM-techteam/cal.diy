import type { AppMeta } from "@calcom/types/App";

export const metadata = {
  linkType: "dynamic",
  name: "Zoom Video",
  // AIM: listing text, publisher and contact are Annuity Gator's, not upstream Cal.com's.
  // The Zoom Marketplace reviewer opens /apps/zoom, and it must match our Zoom app listing
  // (support URL, docs URL) instead of pointing advisors at help@cal.com.
  description:
    "Connect your own Zoom account so every consultation booked with you gets a Zoom meeting automatically. Reschedules move the meeting and cancellations delete it. Remove the app at any time.",
  type: "zoom_video",
  categories: ["conferencing"],
  variant: "conferencing",
  logo: "icon.svg",
  publisher: "Annuity Gator",
  url: "https://book.annuitygator.com/legal/zoom",
  category: "conferencing",
  slug: "zoom",
  title: "Zoom Video",
  email: "support@annuitygator.com",
  appData: {
    location: {
      default: false,
      linkType: "dynamic",
      type: "integrations:zoom",
      label: "Zoom Video",
    },
  },
  dirName: "zoomvideo",
  isOAuth: true,
} as AppMeta;

export default metadata;
