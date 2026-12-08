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
    <div className="h-[100dvh] min-h-[100dvh] w-full bg-[#232a34] print:h-auto print:min-h-0">
      <iframe
        ref={iframeRef}
        src={src}
        title={title}
        onLoad={onLoad}
        className="block h-full w-full border-0 bg-[#232a34]"
      />
    </div>
  );
}
