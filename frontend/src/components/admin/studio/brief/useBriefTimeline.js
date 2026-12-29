import {  } from 'react';

export default function useBriefTimeline({
  brief,
  updateBriefField
}) {
  // Timeline editors
  const updateMilestone = (idx, field, value) => {
    const next = [...(brief.timeline || [])];
    next[idx] = { ...next[idx], [field]: value };
    updateBriefField('timeline', next);
  };

  const addMilestone = () => {
    const next = [
      ...(brief.timeline || []),
      {
        id: `tl_${Date.now()}`,
        time: '',
        phase: `Mốc hoạt động ${(brief.timeline || []).length + 1}`,
        detail: '',
        photoUrls: []
      }
    ];
    updateBriefField('timeline', next);
  };

  const removeMilestone = (idx) => {
    const next = (brief.timeline || []).filter((_, i) => i !== idx);
    updateBriefField('timeline', next);
  };

  const toggleMilestonePhoto = (milestoneIdx, photoUrl) => {
    const next = [...(brief.timeline || [])];
    const current = next[milestoneIdx];
    if (!current) return;
    const urls = Array.isArray(current.photoUrls) ? current.photoUrls : [];
    const exists = urls.includes(photoUrl);
    next[milestoneIdx] = {
      ...current,
      photoUrls: exists ? urls.filter((u) => u !== photoUrl) : [...urls, photoUrl]
    };
    updateBriefField('timeline', next);
  };
  return {
    updateMilestone,
    addMilestone,
    removeMilestone,
    toggleMilestonePhoto
  };
}
