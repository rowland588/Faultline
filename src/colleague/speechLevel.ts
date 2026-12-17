// One constant gain per decoded sentence. Measure only voiced blocks so a
// longer pause doesn't turn the next word up. Keep the existing dynamics.
export function speechGain(buffer: Pick<AudioBuffer,'numberOfChannels'|'sampleRate'|'getChannelData'>): number {
  let peak=0, energy=0, samples=0;
  const block=Math.max(1,Math.round(buffer.sampleRate*.02));
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const data=buffer.getChannelData(channel);
    for(let i=0;i<data.length;i+=block){
      const end=Math.min(i+block,data.length);
      let power=0;
      for(let j=i;j<end;j++){
        const value=data[j];
        peak=Math.max(peak,Math.abs(value));
        power+=value*value;
      }
      if(power>(end-i)*1e-6){energy+=power;samples+=end-i;}
    }
  }
  // No usable signal. Let the caller try device speech instead.
  if(!samples || !Number.isFinite(peak))return 0;
  // Target about -18 dBFS RMS. Limit the lift to 12 dB and keep boosted
  // peaks below full scale. Leave normal and already loud replies alone.
  return Math.max(1,Math.min(4,.89/peak,.125/Math.sqrt(energy/samples)));
}
