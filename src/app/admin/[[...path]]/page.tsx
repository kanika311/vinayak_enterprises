import { redirect } from 'next/navigation';

export default async function AdminRedirect({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path } = await params;
  if (path && path.length > 0 && (path[0] === 'employees' || path[0] === 'tasks')) {
    redirect(`/console/${path.join('/')}`);
  }
  redirect('/console/login');
}
