'use client';

import { useMutation } from '@tanstack/react-query';
import { ImageUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ErrorText } from '@/components/ui';
import { authed } from '@/lib/api';

export function ImageUpload({
  url,
  path,
  onUploaded,
}: {
  url: string | null;
  path: string;
  onUploaded: () => void;
}) {
  const t = useTranslations('admin');
  const upload = useMutation({
    mutationFn: (file: File) => authed('PUT', path, file),
    onSuccess: onUploaded,
  });
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-4">
        {url && (
          <img src={url} alt="" className="size-20 rounded-xl border border-line object-cover" />
        )}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 font-medium focus-within:outline-3 focus-within:outline-ink">
          <ImageUp size={18} />
          {upload.isPending ? t('uploading') : url ? t('changeImage') : t('addImage')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload.mutate(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <ErrorText error={upload.error} />
    </div>
  );
}
