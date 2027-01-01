import type {EventItem} from '../components/EventCard';
// Step 2 navigation placeholders only. Step 4 replaces this with the server catalog (25 events / 7 venues).
export const placeholderEvents:EventItem[]=[
 {slug:'after-hours-live',title:'After Hours Live',meta:'Music · Feb 2027',venue:'Rivermere Concert Hall',price:'From $60',image:require('../../assets/images/after-hours-live.jpg')},
 {slug:'aurora-art-week',title:'Aurora Art Week',meta:'Arts & culture · Feb 2027',venue:'Aurora Gallery',price:'From $35',image:require('../../assets/images/aurora-art-week.jpg')},
 {slug:'midnight-jazz',title:'Midnight Jazz',meta:'Music · Mar 2027',venue:'The Blue Note Theater',price:'From $45',image:require('../../assets/images/midnight-jazz.jpg')},
];
