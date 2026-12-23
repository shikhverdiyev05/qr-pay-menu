'use client';

import { useParams } from 'next/navigation';
import { TableScan } from '@/components/table-scan';

/** The address on a table's QR code: /masa/<number>/<code>. */
export default function TablePage() {
  const { number, code } = useParams<{ number: string; code: string }>();
  return <TableScan scan={{ number, code }} />;
}
