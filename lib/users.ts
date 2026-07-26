// Resolve a connected user's nights, whatever device they wear.
import { ConnectedUser } from "./state";
import { getLiveHistory } from "./oura";
import { getGarminHistory } from "./garmin";
import { NightFeatures } from "./analysis";

export async function historyForUser(u: ConnectedUser): Promise<NightFeatures[]> {
  if (u.source === "garmin" && u.slug) return getGarminHistory(u.slug);
  return getLiveHistory({ ru: u.ru });
}
