import type { SyntheticEvent } from 'react';

interface LedgerFrameProps {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  src: string;
  title: string;
  onLoad: (event: SyntheticEvent<HTMLIFrameElement>) => void;
}

export default function LedgerFrame({
  iframeRef,
  src,
  title,
  onLoad,
}: LedgerFrameProps) {
  return (
    <iframe
      ref={iframeRef}
      src={src}
      title={title}
      onLoad={onLoad}
      className="block h-screen w-full border-0 bg-[#232a34]"
    />
  );
}
