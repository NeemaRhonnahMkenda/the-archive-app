// supabase/functions/book-lookup/index.ts
// Looks books up in ISBNdb (100M+ titles) for The Archive app and website.
// Runs on Supabase, so the ISBNdb key stays secret: the app never sees it.
//
// Request (POST, signed-in users only):  { "isbn": "9780593135204" }  or  { "q": "project hail mary" }
// Response: { "book": BookResult | null }  or  { "books": BookResult[] }  (same shape the app uses)
//
// Deploy:
//   supabase secrets set ISBNDB_API_KEY=your_key
//   supabase functions deploy book-lookup

const ISBNDB = "https://api2.isbndb.com";
const ISBN_PATTERN = /^(?:\d{10}|\d{9}X|\d{13})$/i;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type IsbndbBook = {
  title?: string;
  title_long?: string;
  isbn?: string;
  isbn10?: string;
  isbn13?: string;
  authors?: string[];
  publisher?: string;
  date_published?: string;
  pages?: number;
  binding?: string;
  image?: string;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

/** ISBNdb record → the app's BookResult shape */
export function toResult(b: IsbndbBook) {
  const isbn13 = b.isbn13 && /^\d{13}$/.test(b.isbn13) ? b.isbn13 : null;
  const ten = (b.isbn10 ?? b.isbn ?? "").toUpperCase();
  return {
    title: (b.title_long || b.title || "").trim() || null,
    author: b.authors?.length ? b.authors.slice(0, 3).join(", ") : null,
    isbn10: /^\d{9}[\dX]$/.test(ten) ? ten : null,
    isbn13,
    publisher: b.publisher ?? null,
    publishedDate: b.date_published ?? null,
    pages: typeof b.pages === "number" && b.pages > 0 ? b.pages : null,
    binding: b.binding ?? null,
    coverUrl: b.image ? b.image.replace(/^http:\/\//, "https://") : null,
    openLibraryId: null,
  };
}

async function isbndb(path: string, key: string) {
  const response = await fetch(`${ISBNDB}${path}`, {
    headers: { Authorization: key, Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null; // not in ISBNdb
  if (!response.ok) throw new Error(`ISBNdb answered ${response.status}`);
  return await response.json();
}

export async function handle(
  req: Request,
  key: string | undefined,
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (!key)
    return json({ error: "ISBNDB_API_KEY isn't set on the server." }, 500);

  let body: { isbn?: string; q?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Send JSON with an isbn or q." }, 400);
  }

  try {
    if (body.isbn) {
      const isbn = String(body.isbn).replace(/[-\s]/g, "").toUpperCase();
      if (!ISBN_PATTERN.test(isbn))
        return json({ error: "That isn't a valid ISBN." }, 400);
      const data = (await isbndb(`/book/${isbn}`, key)) as {
        book?: IsbndbBook;
      } | null;
      return json({ book: data?.book?.title ? toResult(data.book) : null });
    }

    const q = String(body.q ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (q.length < 2 || q.length > 120)
      return json({ error: "Search with 2 to 120 characters." }, 400);
    const data = (await isbndb(
      `/books/${encodeURIComponent(q)}?page=1&pageSize=20`,
      key,
    )) as { books?: IsbndbBook[] } | null;
    return json({
      books: (data?.books ?? []).filter((b) => b.title).map(toResult),
    });
  } catch (err) {
    console.error("book-lookup failed:", (err as Error).message);
    // 502 tells the app "didn't answer", so it offers "try again" or "save for later" instead of "not found"
    return json(
      { error: "The book catalogue didn't answer. Try again in a moment." },
      502,
    );
  }
}

// Supabase runs this; signed-in users only (the default JWT check stays on)
declare const Deno:
  | {
      serve: (h: (req: Request) => Response | Promise<Response>) => void;
      env: { get: (k: string) => string | undefined };
    }
  | undefined;
if (typeof Deno !== "undefined")
  Deno.serve((req) => handle(req, Deno!.env.get("ISBNDB_API_KEY")));
