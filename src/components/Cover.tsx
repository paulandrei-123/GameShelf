import { getPlatform } from '../catalog.ts';

interface CoverProps {
  url: string | null;
  title: string;
  platform: string;
}

/** A game case: platform strip on top, the whole cover below, whatever its proportions. */
export const Cover = ({ url, title, platform }: CoverProps) => {
  const { label, band, ink } = getPlatform(platform);
  return (
    <div className="case">
      <div className="case-band" style={{ background: band, color: ink }}>
        {label}
      </div>
      <div className="case-art">
        {url ? (
          <>
            <img className="case-fill" src={url} alt="" aria-hidden="true" />
            <img className="case-image" src={url} alt="" />
          </>
        ) : (
          <span className="case-title">{title}</span>
        )}
      </div>
    </div>
  );
};
