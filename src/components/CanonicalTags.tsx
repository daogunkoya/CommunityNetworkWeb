import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyCanonical } from '@/lib/canonical';

export function CanonicalTags() {
  const location = useLocation();
  useEffect(() => {
    applyCanonical(location.pathname);
  }, [location.pathname]);
  return null;
}
