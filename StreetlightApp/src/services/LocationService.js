import * as Location from 'expo-location';

/**
 * Reverse geocodes latitude and longitude into a readable address string.
 * Resilient against Android's "Geocoder is not running" error by using
 * OpenStreetMap Nominatim and BigDataCloud HTTP fallbacks.
 *
 * @param {number|string} latitude
 * @param {number|string} longitude
 * @param {string} [fallback] Default fallback address if all geocoders fail
 * @returns {Promise<string>}
 */
export const reverseGeocodeCoordinates = async (latitude, longitude, fallback = 'N/A') => {
  const lat = typeof latitude === 'string' ? parseFloat(latitude) : latitude;
  const lng = typeof longitude === 'string' ? parseFloat(longitude) : longitude;

  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    isNaN(lat) ||
    isNaN(lng) ||
    (lat === 0 && lng === 0)
  ) {
    return fallback;
  }

  // 1. Try native Expo reverseGeocodeAsync if foreground permission is already granted.
  // Avoid requesting permission here because that triggers an OS modal that pauses the activity,
  // which causes Expo Location to throw "Geocoder is not running".
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm && perm.status === 'granted') {
      const results = await Location.reverseGeocodeAsync({
        latitude: lat,
        longitude: lng,
      });

      if (Array.isArray(results) && results.length > 0) {
        const addressResult = results[0];
        const parts = [
          addressResult.streetNumber,
          addressResult.street || addressResult.name,
          addressResult.district || addressResult.city,
          addressResult.region,
          addressResult.postalCode,
        ].filter(Boolean);

        if (parts.length > 0) {
          return parts.join(', ');
        }
      }
    }
  } catch (_nativeErr) {
    // Native Android Geocoder is not running or rejected - proceed to HTTP fallback
  }

  // 2. HTTP Fallback: OpenStreetMap Nominatim reverse geocode (works without device GPS permission and even when Android Geocoder service is stopped)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'StreetlightApp/1.0',
          Accept: 'application/json',
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data && data.address) {
        const addr = data.address;
        const street = addr.road || addr.street || addr.pedestrian || addr.footway || '';
        const sub = addr.suburb || addr.neighbourhood || addr.residential || '';
        const city = addr.city || addr.town || addr.village || addr.county || addr.district || '';
        const state = addr.state || '';
        const postcode = addr.postcode || '';

        const parts = [
          addr.house_number,
          street,
          sub,
          city,
          state,
          postcode,
        ].filter(Boolean);

        if (parts.length > 0) {
          return parts.join(', ');
        }
        if (data.display_name) {
          return data.display_name;
        }
      }
    }
  } catch (_httpErr) {
    // HTTP fallback timed out or network error
  }

  // 3. Secondary HTTP Fallback: BigDataCloud client-side reverse geocode
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data) {
        const parts = [
          data.locality && data.locality !== data.city ? data.locality : '',
          data.city,
          data.principalSubdivision,
          data.postcode,
        ].filter(Boolean);

        if (parts.length > 0) {
          return parts.join(', ');
        }
      }
    }
  } catch (_bdcErr) {
    // BigDataCloud fallback failed
  }

  // 4. Return stable fallback address
  return fallback;
};

export default {
  reverseGeocodeCoordinates,
};
