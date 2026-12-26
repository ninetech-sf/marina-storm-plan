import { dicts, type Lang } from "@/i18n";

/** Plain text on purpose: AWS does not let others use the Amplify logo. */
export const BuiltWith = ({ lang }: { lang: Lang }) => (
  <p className="px-4 pb-6 text-center text-sm text-muted">{dicts[lang].builtWith}</p>
);
