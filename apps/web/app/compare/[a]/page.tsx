// /compare/<a>?with=<b>: the report page's "Compare with" form lands here and goes to /compare/<a>/<b>.
import { normalizeTarget } from '@glimstack/url-safety';
import { notFound, redirect } from 'next/navigation';

type Props = {
  params: Promise<{ a: string }>;
  searchParams: Promise<{ with?: string | string[] }>;
};

export default async function CompareWith({ params, searchParams }: Props) {
  const other = (await searchParams).with;
  const a = normalizeTarget((await params).a);
  const b = normalizeTarget(typeof other === 'string' ? other : '');
  if (!a.ok) notFound();
  redirect(b.ok ? `/compare/${a.hostname}/${b.hostname}` : `/site/${a.hostname}`);
}
