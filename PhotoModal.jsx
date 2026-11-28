import { useEffect, useState } from 'react';
import { api } from '../api.js';

// Shows one trade's photo in a pop-up. The photo is loaded only when opened.
export default function PhotoModal({ trade, uid, onClose }) {
  const [photo, setPhoto] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    api.photo(trade._id, uid)
      .then((r) => { if (alive) { r.photo ? setPhoto(r.photo) : setErr('No photo saved for this trade'); } })
      .catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [trade._id, uid]);

  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-top">
          <b>Trade photo</b>
          <button className="btn small" type="button" onClick={onClose}>Close</button>
        </div>
        {!photo && !err && <p className="hint">Loading photo...</p>}
        {err && <p className="err">{err}</p>}
        {photo && <img src={photo} alt="Chart for this trade" />}
      </div>
    </div>
  );
}
