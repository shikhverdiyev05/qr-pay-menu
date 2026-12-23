'use client';

import { useParams } from 'next/navigation';
import { TableScan } from '@/components/table-scan';

/** The first QR address, /t/<token>: printed codes from before /masa keep working. */
export default function ScanPage() {
  const { token } = useParams<{ token: string }>();
  return <TableScan scan={{ token }} />;
}
