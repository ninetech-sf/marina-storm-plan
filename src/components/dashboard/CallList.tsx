import { callOrder, type BoardBoat } from "@/lib/board";
import { dicts, type Lang } from "@/i18n";
import { StateTag } from "../StateTag";

export function CallList({ lang, boats, onSelect }: { lang: Lang; boats: BoardBoat[]; onSelect: (id: string) => void }) {
  const t = dicts[lang].calls;
  const list = callOrder(boats);
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-xl font-bold">{t.title}</h2>
      <p className="mt-1 text-muted">{list.length ? t.intro : t.empty}</p>
      <ul className="mt-3">
        {list.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2">
            <button className="min-h-11 min-w-0 flex-1 basis-52 text-left" onClick={() => onSelect(b.id)}>
              <span className="font-semibold underline decoration-line decoration-2 underline-offset-4">{b.name}</span>
              <span className="block text-sm text-muted">
                {b.owner_name}{b.slip && `, ${b.slip.code} (${dicts[lang].exposure[b.slip.exposure].toLowerCase()})`}
              </span>
            </button>
            <StateTag lang={lang} state={b.state} />
            {b.owner_phone && (
              <a className="btn" href={`tel:${b.owner_phone.replace(/[^+\d]/g, "")}`} aria-label={`${t.call}: ${b.owner_name}`}>{t.call}</a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
