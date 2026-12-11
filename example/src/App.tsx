import { useEffect, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MapSocket, MapSocketError } from '@mapsocket/react-native';

// Use your publishable key (Dashboard → API keys). Never put an sk_ key in an app.
const PUBLISHABLE_KEY = 'pk_live_example';

export default function App() {
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => setLog((l) => [line, ...l].slice(0, 50));

  const run = (label: string, fn: () => Promise<unknown>) => async () => {
    try {
      const result = await fn();
      add(`${label}: ${JSON.stringify(result ?? 'ok')}`);
    } catch (e) {
      const err = e as MapSocketError;
      add(`${label} failed: ${err.code} ${err.message}`);
    }
  };

  useEffect(() => {
    MapSocket.initialize(PUBLISHABLE_KEY, { logLevel: 'debug' })
      .then(() => MapSocket.setUserId('example-user'))
      .then(() => add('initialized'))
      .catch((e: MapSocketError) => add(`initialize failed: ${e.code}`));

    const offEvents = MapSocket.on('events', ({ events }) =>
      events.forEach((ev) =>
        add(`event ${ev.type} ${ev.geofence?.externalId ?? ''}`)
      )
    );
    const offLocation = MapSocket.on('location', (u) =>
      add(
        `location ${u.status} ${u.location.latitude.toFixed(5)},${u.location.longitude.toFixed(5)}`
      )
    );
    const offError = MapSocket.on('error', (e) =>
      add(`error ${e.code}: ${e.message}`)
    );
    return () => {
      offEvents();
      offLocation();
      offError();
    };
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>MapSocket</Text>
      <View style={styles.buttons}>
        <Button
          title="Request permissions (background)"
          onPress={run('requestPermissions', () =>
            MapSocket.requestPermissions(true)
          )}
        />
        <Button
          title="Track once"
          onPress={run('trackOnce', async () => {
            const r = await MapSocket.trackOnce();
            return { events: r.events.length, place: r.place?.name ?? null };
          })}
        />
        <Button
          title="Start tracking (responsive)"
          onPress={run('startTracking', () =>
            MapSocket.startTracking('responsive')
          )}
        />
        <Button
          title="Stop tracking"
          onPress={run('stopTracking', () => MapSocket.stopTracking())}
        />
        <Button
          title="Context at Tokyo Station"
          onPress={run('getContext', () =>
            MapSocket.getContext(35.6812, 139.7671)
          )}
        />
        <Button
          title="Elevation of Mt Fuji"
          onPress={run('getElevation', () =>
            MapSocket.getElevation([{ latitude: 35.3606, longitude: 138.7274 }])
          )}
        />
      </View>
      <ScrollView style={styles.log}>
        {log.map((line, i) => (
          <Text key={i} style={styles.line}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, paddingTop: 64 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 12 },
  buttons: { gap: 8 },
  log: { marginTop: 16 },
  line: { fontFamily: 'Menlo', fontSize: 12, marginBottom: 4 },
});
