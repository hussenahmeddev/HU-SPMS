import { CoreActorRole } from '../enums/domain.enums';

export interface AnnouncementAudienceRecord {
  audience: string;
  status: string;
  scheduledAt: Date | string | null;
}

export interface AnnouncementActor {
  permissions?: string[];
  roles?: CoreActorRole[];
}

export function isAnnouncementEditor(user: AnnouncementActor): boolean {
  if (user.permissions?.includes('announcements:update')) return true;
  return Boolean(
    user.roles?.includes(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT) ||
      user.roles?.includes(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE),
  );
}

export function announcementAudienceMatches(audience: string, roles: CoreActorRole[]): boolean {
  const normalized = (audience || 'ALL').toUpperCase();
  if (normalized === 'ALL') return true;
  if (normalized === 'STUDENTS') return roles.includes(CoreActorRole.STUDENT);
  if (normalized === 'STAFF') return !roles.includes(CoreActorRole.STUDENT);
  if (normalized === 'EXECUTIVES') {
    return (
      roles.includes(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT) ||
      roles.includes(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE) ||
      roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD) ||
      roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    );
  }
  return true;
}

export function isAnnouncementVisible(
  announcement: AnnouncementAudienceRecord,
  user: AnnouncementActor,
  now: Date = new Date(),
): boolean {
  if (isAnnouncementEditor(user)) return true;
  if (!announcementAudienceMatches(announcement.audience, user.roles || [])) return false;
  if (announcement.status === 'DRAFT' || announcement.status === 'ARCHIVED') return false;
  if (announcement.status === 'SCHEDULED') {
    const scheduledTime = announcement.scheduledAt ? new Date(announcement.scheduledAt).getTime() : 0;
    return Number.isFinite(scheduledTime) && scheduledTime <= now.getTime();
  }
  return announcement.status === 'PUBLISHED';
}

export function filterAnnouncementsForUser<T extends AnnouncementAudienceRecord>(
  announcements: T[],
  user: AnnouncementActor,
  now: Date = new Date(),
): T[] {
  return announcements.filter((announcement) => isAnnouncementVisible(announcement, user, now));
}