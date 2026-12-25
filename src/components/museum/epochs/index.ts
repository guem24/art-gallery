import type { Epoch } from "../engine/types";
import abstractExpressionism from "./abstract-expressionism";
import baroque from "./baroque";
import contemporaryAfrican from "./contemporary-african";
import expressionism from "./expressionism";
import impressionism from "./impressionism";
import gothic from "./medieval-gothic";
import neoclassicism from "./neoclassicism";
import popArt from "./pop-art";
import postImpressionism from "./post-impressionism";
import realism from "./realism";
import renaissance from "./renaissance";
import rococo from "./rococo";
import romanticism from "./romanticism";
import surrealism from "./surrealism";

/** The building for each period, keyed by the period's slug in the database. */
const EPOCHS: Record<string, Epoch> = {
  "medieval-gothic": gothic,
  renaissance,
  baroque,
  rococo,
  neoclassicism,
  romanticism,
  realism,
  impressionism,
  "post-impressionism": postImpressionism,
  expressionism,
  surrealism,
  "abstract-expressionism": abstractExpressionism,
  "pop-art": popArt,
  "contemporary-african": contemporaryAfrican,
};

export const epochFor = (slug: string): Epoch => EPOCHS[slug] ?? neoclassicism;
