import { notFound } from 'next/navigation';

/** Sends every unknown address to the translated not-found page. */
export default function UnknownPage() {
  notFound();
}
