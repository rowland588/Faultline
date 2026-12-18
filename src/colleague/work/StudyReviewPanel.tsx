import {reviewStudy} from './studyReview';
import type {Receipt} from './returnedStudy';

export function StudyReview({receipt}:{receipt:Receipt}){
  const review=reviewStudy(receipt);
  if(!review)return null;
  return <div className="study-review" role="group" aria-label="Checked study review">
    <strong>{review.finding}</strong>
    <p>{review.limit}</p>
    <p><b>Next check</b> · {review.next}</p>
  </div>;
}

