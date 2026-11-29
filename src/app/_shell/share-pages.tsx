import { CameraIcon, LinkIcon, PackageIcon, VideoCameraIcon } from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import type { SharePageDef } from '@/features/sharing/presentation/share-sheet.sheet';

/**
 * The things the Share dialog offers, in the order shown. Each page loads the first time it is opened (use `next/dynamic` so the kiosk never downloads
 * them). Adding a page: build its component, then add one entry here. The dialog (features/sharing) gets this list from ShareHost, so it imports no other feature.
 */
export const SHARE_PAGES: SharePageDef[] = [
  {
    id: 'snapshot',
    title: 'Take a picture',
    blurb: 'Save the 3D view as a sharp PNG, on a transparent background if you like',
    icon: <CameraIcon size={18} />,
    Page: dynamic(() => import('@/features/snapshots/presentation/snapshot-page')),
  },
  {
    id: 'video',
    title: 'Record a turntable video',
    blurb: 'A slow spin round the home, saved as a video file',
    icon: <VideoCameraIcon size={18} />,
    Page: dynamic(() => import('@/features/snapshots/presentation/video-page')),
  },
  {
    id: 'link',
    title: 'Share a read-only link',
    blurb: 'A web address that lets someone look around the home, with a PIN if you like',
    icon: <LinkIcon size={18} />,
    Page: dynamic(() => import('@/features/guests/presentation/guest-links')),
  },
  {
    id: 'pack',
    title: 'My pieces',
    blurb: 'Pack your own furniture into a file, or add a pack from someone else',
    icon: <PackageIcon size={18} />,
    Page: dynamic(() => import('@/features/sharing/presentation/share-packs')),
  },
];
