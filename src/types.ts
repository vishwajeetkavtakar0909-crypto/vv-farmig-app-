export type UserRole = 'farmer' | 'landowner' | 'machine_owner' | 'helper' | 'partner';

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  location?: {
    lat: number;
    lng: number;
    address: string;
  };
  farmDetails?: {
    size: number;
    crops: string[];
    ownershipType: string;
  };
}

export interface Machine {
  id: string;
  ownerId: string;
  type: 'Tractor' | 'JCB' | 'Drone' | 'Harvester' | 'Other';
  name: string;
  photoUrl: string;
  numberPlate: string;
  rentPerAcre?: string;
  rentPerDay?: string;
  status: 'online' | 'offline' | 'on_work';
  location: string;
  contact: string;
  ownerName: string;
  driverName: string;
  driverPhone: string;
  experience: string;
  rating: number;
  description: string;
}

export interface Helper {
  id: string;
  name: string;
  workType: string[];
  dailyCost: string;
  teamSize: number;
  location: string;
  status: 'available' | 'busy';
  contact: string;
  experience: string;
  rating: number;
  description: string;
}

export interface CropRecord {
  id: string;
  name: string;
  area: number;
  plantingDate: string;
  expectedHarvestDate: string;
  investment: number;
  returns?: number;
  status: 'planned' | 'growing' | 'harvested';
}
