export interface LatLon { lat: number; lon: number }
export interface PointPickerProps {
  point?: LatLon;
  /** Where to look when there's no pin yet, such as a searched place. */
  center?: LatLon;
  onPick: (p: LatLon) => void;
  height?: number;
}
