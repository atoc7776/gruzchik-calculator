import { MapProvider } from '../types/calculator';

const CITY_OR_LOCALITY_REGEX =
  /(?:кишин[её]в|кишин|chi[sș]in[aă]u|kishinev|дурлешт|durle[sș]ti|кодру|codru|ст[эа]учен|st[aă]uceni|бубуеч|bubuieci|трушен|tru[sș]eni|бачой|b[aă]cioi|крикова|cricova|сынджер|s[iî]ngera|ватра|vatra|гидигич|ghidighici|гратиешт|gr[aă]tie[sș]ti|тохатин|tohatin|будешт|bude[sș]ti|чореску|ciorescu|колониц|coloni[tț]a|яловен|ialoveni|бельц|b[aă]l[tț]i|оргеев|orhei|унген|ungheni|кагул|cahul|молдов|moldova|^\s*(?:г\.|м\.|mun\.|or\.|s\.|с\.))/i;

const STREET_OR_DISTRICT_HINT_REGEX =
  /(?:^|[\s,])(?:ул\.?|улица|пр\.?|пр-т|проспект|пер\.?|переулок|бул\.?|бульвар|б-р|шоссе|ш\.|str\.?|strada|bd\.?|bulevardul|sos\.?|șoseaua|aleea|piata|piața|сектор|рышкановк|ботаник|чекан|буйкан|центр|телецентр|старая\s+почта|скулянк|почт|r[aâ][sș]cani|botanica|ciocana|buiucani|centru|telecentru|posta\s+veche|poșta\s+veche|sculeanca|дачи[яи]|dacia|дечебал|decebal|штефан|ștefan|stefan|алба[\s-]+юли|alba[\s-]+iulia|московск|moscova|мирча\s+чел\s+б[эа]трын|mircea\s+cel\s+b[aă]tr[iî]n|виеру|vieru|алеск[уо]|alecsandri|пушкин|pu[sș]kin|измаил|ismail|негруцци|negruzzi|тигина|tighina|каля\s+ешилор|calea\s+ie[sș]ilor|каля\s+орхеюлуй|calea\s+orheiului|хынчешт|h[iî]nce[sș]ti|индепенденц|independen[tț]ei|траян|traian|куза[\s-]+вод[эа]|cuza[\s-]+vod[aă]|гренобля|grenoble|миориц|miori[tț]a|сфатул\s+ц[эа]рий|sfatul\s+[tț][aă]rii|кишин|chi[sș]in[aă]u|дурлешт|durle[sș]ti|ст[эа]учен|st[aă]uceni|кодру|codru|яловен|ialoveni)(?:$|[\s.,/0-9])/i;

const NON_ADDRESS_UNIT_BEFORE_REGEX =
  /(?:этаж|эт\.?|et\.?|etaj|под[ъь]езд|кв\.?|ap\.?|квартира|час|часа|часов|ora|ore|мин|min|грузч|hamal|мешк|saci|кг|kg|рулон|sul|лей|lei|mdl|лист|foi|шт|buc)/i;

const NON_ADDRESS_UNIT_AFTER_REGEX =
  /^\s*\d+\s*(?:этаж|эт\.?|et\.?|etaj|час|часа|часов|ora|ore|h|мин|min|грузч|hamal|чел|pers|мешк|saci|кг|kg|рулон|sul|лей|lei|mdl|лист|foi|шт|buc)(?:$|[\s.,;!/])/i;

export function hasCityInAddress(address: string): boolean {
  return CITY_OR_LOCALITY_REGEX.test(address.trim());
}

export function normalizeAddressForMap(rawAddress: string): string {
  const cleaned = rawAddress.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Кишинёв';
  if (hasCityInAddress(cleaned)) return cleaned;
  return `Кишинёв, ${cleaned}`;
}

export function buildMapUrl(rawAddress: string, provider: MapProvider): string {
  const query = encodeURIComponent(normalizeAddressForMap(rawAddress));
  switch (provider) {
    case 'yandex':
      return `https://yandex.ru/maps/?text=${query}`;
    case 'waze':
      return `https://waze.com/ul?q=${query}&navigate=yes`;
    case 'google':
    default:
      return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }
}

function cleanCandidateSegment(segment: string): string {
  return segment
    .replace(/\b(?:\+?373|0)[\d\s()-]{6,12}\b/g, ' ') // strip phone numbers
    .replace(/^\d{1,2}:\d{2}\s*[-—·,]?\s*/, '') // strip leading HH:MM time
    .replace(/\s+/g, ' ')
    .replace(/^[,;\-—\s]+|[,;\-—\s]+$/g, '')
    .trim();
}

function looksLikeAddress(text: string): boolean {
  if (!text || text.length < 3) return false;
  if (STREET_OR_DISTRICT_HINT_REGEX.test(text)) {
    return true;
  }

  // Reject pure counts / floor / duration / weight expressions (e.g. "этаж 5", "5 эт", "30 кг")
  if (NON_ADDRESS_UNIT_AFTER_REGEX.test(text)) {
    return false;
  }

  // Match patterns like "Дачия 50", "Миорица 12/2", "Dacia 50A", "ул. Пушкина 14"
  const streetAndNumberMatch = text.match(
    /([\p{L}]{3,}(?:[\s-][\p{L}0-9]+){0,3})\s+(\d{1,4}[а-яa-z]?(?:\/\d{1,3}[а-яa-z]?)?)\b/iu
  );
  if (streetAndNumberMatch) {
    const wordPart = streetAndNumberMatch[1];
    if (!NON_ADDRESS_UNIT_BEFORE_REGEX.test(wordPart)) {
      return true;
    }
  }

  return false;
}

export function extractAddressFromComment(comment?: string): string | null {
  if (!comment || !comment.trim()) return null;
  const raw = comment.trim();

  // Comments transferred from Preorders use "09:00 · Дачия 50 · детали"
  if (raw.includes('·')) {
    const parts = raw
      .split('·')
      .map((p) => p.trim())
      .filter(Boolean);

    const nonTimeParts = parts.filter((p) => !/^\d{1,2}:\d{2}$/.test(p));
    for (const part of nonTimeParts) {
      const cleaned = cleanCandidateSegment(part);
      if (looksLikeAddress(cleaned)) return cleaned;
    }
    // If preceded by time like "09:00 · Дачия 50", first non-time segment is the address
    if (parts.length >= 2 && /^\d{1,2}:\d{2}$/.test(parts[0])) {
      const candidate = cleanCandidateSegment(parts[1]);
      if (candidate.length >= 3 && !NON_ADDRESS_UNIT_AFTER_REGEX.test(candidate)) {
        return candidate;
      }
    }
  }

  const cleanedWhole = cleanCandidateSegment(raw);
  if (looksLikeAddress(cleanedWhole)) {
    // If trailing details come after comma & house number (e.g., "Дачия 50, 5 эт без лифта"),
    // check comma chunks so map query stays crisp without floor notes when not part of city prefix.
    const commaParts = cleanedWhole.split(',').map((s) => s.trim()).filter(Boolean);
    if (commaParts.length >= 2) {
      const firstTwo = `${commaParts[0]}, ${commaParts[1]}`;
      if (hasCityInAddress(commaParts[0]) && looksLikeAddress(commaParts[1])) {
        return firstTwo;
      }
      if (
        looksLikeAddress(commaParts[0]) &&
        (NON_ADDRESS_UNIT_AFTER_REGEX.test(commaParts[1]) ||
          NON_ADDRESS_UNIT_BEFORE_REGEX.test(commaParts[1]))
      ) {
        return commaParts[0];
      }
    }
    return cleanedWhole;
  }

  return null;
}
