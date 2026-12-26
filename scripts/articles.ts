/** First articles of the blog, French and Arabic. General perfume knowledge only: nothing here claims a test, a rating or a duration the store has not measured. */
export type Draft = { slug: string; gender?: 'men' | 'women'; seo: { title: { fr: string; ar: string }; description: { fr: string; ar: string } }; title: { fr: string; ar: string }; excerpt: { fr: string; ar: string }; body: { fr: string; ar: string } };

export const ARTICLES: Draft[] = [
  {
    slug: 'meilleurs-parfums-homme-maroc', gender: 'men',
    title: { fr: 'Meilleurs parfums homme au Maroc : comment trouver le vôtre', ar: 'أفضل العطور الرجالية في المغرب: كيف تجد عطرك' },
    seo: { title: { fr: 'Meilleurs parfums homme au Maroc : le guide', ar: 'أفضل العطور الرجالية في المغرب: دليل الاختيار' },
      description: { fr: 'Quel parfum homme choisir au Maroc ? Les familles olfactives, le bon parfum pour le bureau, le soir ou l’été, et les vérifications à faire avant d’acheter.', ar: 'كيف تختار أفضل عطر رجالي في المغرب: العائلات العطرية، عطر العمل والمساء والصيف، وما يجب التحقق منه قبل الشراء.' } },
    excerpt: { fr: 'Le meilleur parfum homme n’est pas le plus cher : c’est celui qui va avec votre peau, votre journée et la saison.', ar: 'أفضل عطر رجالي ليس الأغلى ثمنا، بل الذي يناسب بشرتك ويومك والفصل الذي تعيشه.' },
    body: {
      fr: `<p>Il n’existe pas de classement valable pour tout le monde. Un même parfum change d’une peau à l’autre, et celui qui plaît le soir peut fatiguer au bureau. Voici une méthode simple pour réduire le choix à deux ou trois flacons.</p>
<h2>Partez de la famille olfactive</h2>
<ul><li><strong>Boisé</strong> : cèdre, santal, vétiver. Sobre, facile à porter toute la semaine.</li><li><strong>Oriental ou ambré</strong> : ambre, vanille, résines, épices. Chaud, plutôt pour le soir et l’hiver.</li><li><strong>Oud et cuir</strong> : une signature marquée, au cœur de la parfumerie du Golfe. Mieux vaut l’essayer sur peau avant de l’adopter.</li><li><strong>Frais</strong> : agrumes, gingembre, notes marines. Le choix évident quand il fait chaud.</li></ul>
<h2>Choisissez selon le moment</h2>
<h3>Pour le travail</h3><p>Un boisé discret ou un frais, une à deux pulvérisations. Vos collègues doivent le sentir de près, pas depuis le couloir.</p>
<h3>Pour le soir et les occasions</h3><p>Les notes ambrées, le tabac, l’oud ou les épices ont plus de présence. Une à trois pulvérisations suffisent.</p>
<h3>Pour l’été</h3><p>Préférez les agrumes, la lavande ou le thé. La chaleur amplifie les parfums sucrés et les rend vite lourds.</p>
<h2>Vérifiez avant d’acheter</h2>
<ul><li>La contenance : comparez les prix à millilitres égaux.</li><li>La concentration, quand la maison l’indique : eau de toilette, eau de parfum ou extrait. <a href="/blog/eau-de-parfum-ou-eau-de-toilette">Voir la différence</a>.</li><li>Les notes déclarées : si vous détestez la vanille, un oriental gourmand ne vous conviendra pas, quelle que soit sa réputation.</li><li>Les conditions de livraison et de paiement.</li></ul>
<h2>Par où commencer</h2>
<p>Parcourez nos <a href="/parfum-homme">parfums pour homme</a>, regardez les <a href="/parfum-oriental">orientaux</a> et les <a href="/parfum-oud">parfums à l’oud</a>, ou répondez à quelques questions dans <a href="/match">le test de goût</a> pour recevoir une sélection.</p>`,
      ar: `<p>لا يوجد ترتيب واحد يصلح للجميع. العطر نفسه يتغير من بشرة إلى أخرى، وما يعجبك في المساء قد يكون ثقيلا في المكتب. هذه طريقة بسيطة لتحصر الاختيار في قارورتين أو ثلاث.</p>
<h2>ابدأ بالعائلة العطرية</h2>
<ul><li><strong>خشبي</strong>: أرز وصندل وفيتيفر. هادئ وسهل الاستعمال طوال الأسبوع.</li><li><strong>شرقي أو عنبري</strong>: عنبر وفانيليا وراتنجات وتوابل. دافئ، يناسب المساء والشتاء أكثر.</li><li><strong>عود وجلد</strong>: بصمة قوية في قلب العطور الخليجية. من الأفضل تجربته على البشرة قبل اعتماده.</li><li><strong>منعش</strong>: حمضيات وزنجبيل ونفحات بحرية. الاختيار الواضح في الحر.</li></ul>
<h2>اختر حسب المناسبة</h2>
<h3>للعمل</h3><p>عطر خشبي هادئ أو منعش، برشة أو رشتين. يكفي أن يشمه من يقترب منك.</p>
<h3>للمساء والمناسبات</h3><p>العنبر والتبغ والعود والتوابل حضورها أقوى. من رشة إلى ثلاث رشات تكفي.</p>
<h3>للصيف</h3><p>فضّل الحمضيات أو اللافندر أو الشاي. الحرارة تقوّي العطور الحلوة وتجعلها ثقيلة بسرعة.</p>
<h2>تحقق قبل الشراء</h2>
<ul><li>السعة: قارن الأثمنة على نفس عدد المليلترات.</li><li>التركيز عندما تذكره الدار: أو دو تواليت أو أو دو بارفان أو إكستريه. <a href="/blog/eau-de-parfum-ou-eau-de-toilette">اعرف الفرق</a>.</li><li>النوتات المعلنة: إن كنت لا تحب الفانيليا فلن يناسبك عطر شرقي حلو مهما كانت شهرته.</li><li>شروط التوصيل والدفع.</li></ul>
<h2>من أين تبدأ</h2>
<p>تصفح <a href="/parfum-homme">العطور الرجالية</a>، أو <a href="/parfum-oriental">العطور الشرقية</a> و<a href="/parfum-oud">عطور العود</a>، أو أجب عن بضعة أسئلة في <a href="/match">اختبار الذوق</a> لتحصل على اقتراحات تناسبك.</p>` },
  },
  {
    slug: 'meilleurs-parfums-femme-maroc', gender: 'women',
    title: { fr: 'Meilleurs parfums femme au Maroc : bien choisir selon son style', ar: 'أفضل العطور النسائية في المغرب: كيف تختارين حسب ذوقك' },
    seo: { title: { fr: 'Meilleurs parfums femme au Maroc : le guide', ar: 'أفضل العطور النسائية في المغرب: دليل الاختيار' },
      description: { fr: 'Floral, vanillé, musqué ou oriental : un guide clair pour choisir un parfum femme au Maroc selon votre style, l’occasion et la saison.', ar: 'زهري أو فانيليا أو مسكي أو شرقي: دليل واضح لاختيار عطر نسائي في المغرب حسب ذوقك والمناسبة والفصل.' } },
    excerpt: { fr: 'Floral, gourmand, musqué ou oriental : quatre styles, et comment reconnaître le vôtre.', ar: 'زهري أو حلو أو مسكي أو شرقي: أربعة أنماط، وكيف تعرفين الذي يشبهك.' },
    body: {
      fr: `<p>Le bon parfum est celui que vous avez envie de remettre demain. Pour le trouver sans tout essayer, commencez par reconnaître le style que vous aimez déjà.</p>
<h2>Quatre styles à connaître</h2>
<ul><li><strong>Floral</strong> : rose, jasmin, fleur d’oranger, tubéreuse. Féminin et facile à offrir.</li><li><strong>Gourmand</strong> : vanille, caramel, fruits. Doux et enveloppant, surtout quand il fait frais.</li><li><strong>Musqué et poudré</strong> : musc blanc, iris. Une impression de propre, discrète, idéale tous les jours.</li><li><strong>Oriental</strong> : ambre, oud, safran, résines. Plus de caractère, pour le soir et les fêtes.</li></ul>
<h2>Reconnaître son goût</h2>
<p>Pensez aux deux derniers parfums que vous avez terminés et lisez leurs notes. Les ingrédients qui reviennent dans les deux sont votre point de départ. À l’inverse, notez ce qui vous donne mal à la tête : c’est souvent la même note.</p>
<h2>Un parfum pour chaque occasion</h2>
<h3>Au quotidien</h3><p>Un musc ou un floral léger se porte partout et ne gêne personne.</p>
<h3>Mariage, Aïd, soirée</h3><p>Un oriental floral, une rose à l’oud ou un ambré ont la présence qu’il faut. Beaucoup de maisons du Golfe proposent aussi des huiles, à poser en petite touche avant le parfum.</p>
<h3>Pour offrir</h3><p>Si vous ne connaissez pas ses goûts, évitez l’oud très marqué. Un floral musqué ou un <a href="/coffret-parfum">coffret</a> de petits formats laisse la personne choisir.</p>
<h2>Par où commencer</h2>
<p>Voyez nos <a href="/parfum-femme">parfums pour femme</a> et nos <a href="/parfum-mixte">parfums mixtes</a> : dans la parfumerie du Golfe, beaucoup de compositions se portent par tous. Vous hésitez encore ? <a href="/match">Le test de goût</a> propose une sélection en quelques questions.</p>`,
      ar: `<p>العطر المناسب هو الذي ترغبين في وضعه غدا مرة أخرى. ولكي تجديه دون تجربة كل شيء، ابدئي بمعرفة النمط الذي تحبينه أصلا.</p>
<h2>أربعة أنماط تستحق المعرفة</h2>
<ul><li><strong>زهري</strong>: ورد وياسمين وزهر البرتقال ومسك الروم. أنثوي وسهل للإهداء.</li><li><strong>حلو</strong>: فانيليا وكراميل وفواكه. ناعم ودافئ، خاصة في الجو البارد.</li><li><strong>مسكي وبودري</strong>: مسك أبيض وسوسن. إحساس بالنظافة، هادئ ومناسب لكل يوم.</li><li><strong>شرقي</strong>: عنبر وعود وزعفران وراتنجات. شخصية أقوى للمساء والأعياد.</li></ul>
<h2>كيف تعرفين ذوقك</h2>
<p>تذكري آخر عطرين أنهيتِ قارورتيهما واقرئي نوتاتهما. المكونات التي تتكرر في الاثنين هي نقطة البداية. وسجلي أيضا ما يسبب لك الصداع، فغالبا ما تكون النوتة نفسها.</p>
<h2>عطر لكل مناسبة</h2>
<h3>لكل يوم</h3><p>عطر مسكي أو زهري خفيف يناسب كل الأماكن ولا يزعج أحدا.</p>
<h3>العرس والعيد والسهرة</h3><p>عطر شرقي زهري أو ورد مع العود أو عنبري له الحضور المطلوب. كثير من الدور الخليجية تقدم أيضا زيوتا عطرية توضع بلمسة صغيرة قبل العطر.</p>
<h3>للهدية</h3><p>إن كنت لا تعرفين ذوقها فتجنبي العود القوي. عطر زهري مسكي أو <a href="/coffret-parfum">كوفري</a> بأحجام صغيرة يترك لها حرية الاختيار.</p>
<h2>من أين تبدئين</h2>
<p>شاهدي <a href="/parfum-femme">العطور النسائية</a> و<a href="/parfum-mixte">العطور المختلطة</a>، فكثير من العطور الخليجية يناسب الجميع. ما زلت مترددة؟ <a href="/match">اختبار الذوق</a> يقترح عليك عطورا بعد بضعة أسئلة.</p>` },
  },
  {
    slug: 'comment-choisir-son-parfum',
    title: { fr: 'Comment choisir son parfum, étape par étape', ar: 'كيف تختار عطرك خطوة بخطوة' },
    seo: { title: { fr: 'Comment choisir son parfum : guide simple', ar: 'كيف تختار عطرك: دليل بسيط' },
      description: { fr: 'Notes de tête, de cœur et de fond, essai sur peau, saison et budget : les étapes pour choisir un parfum sans se tromper, même en ligne.', ar: 'نوتات البداية والقلب والقاعدة، التجربة على البشرة، الفصل والميزانية: خطوات اختيار العطر دون خطأ، حتى عبر الإنترنت.' } },
    excerpt: { fr: 'Lire une pyramide olfactive, essayer sur peau, attendre : la méthode pour ne pas regretter son achat.', ar: 'اقرأ الهرم العطري، جرّب على بشرتك، وانتظر: طريقة تجنبك الندم على الشراء.' },
    body: {
      fr: `<p>Beaucoup de déceptions viennent de la même erreur : décider dans les dix premières secondes. Un parfum évolue, et ce que vous sentez au départ n’est pas ce que vous porterez l’après-midi.</p>
<h2>Comprendre la pyramide olfactive</h2>
<ul><li><strong>Notes de tête</strong> : les premières minutes. Agrumes, fruits, épices fraîches.</li><li><strong>Notes de cœur</strong> : elles apparaissent ensuite. Fleurs, épices, thé.</li><li><strong>Notes de fond</strong> : elles restent le plus longtemps. Bois, ambre, musc, vanille, oud.</li></ul>
<p>Lisez surtout les notes de fond : c’est avec elles que vous passerez le plus de temps.</p>
<h2>Essayer correctement</h2>
<ol><li>Vaporisez une fois sur le poignet, sans frotter.</li><li>Attendez au moins une demi-heure avant de juger.</li><li>N’essayez pas plus de trois parfums le même jour : le nez se fatigue.</li><li>Sentez à nouveau en fin de journée.</li></ol>
<h2>Tenir compte de la saison</h2>
<p>La chaleur fait ressortir les notes sucrées et épaisses. Au printemps et en <a href="/blog/quel-parfum-pour-l-ete">été</a>, cherchez la fraîcheur. En hiver, l’ambre, la vanille et l’oud trouvent leur place.</p>
<h2>Choisir en ligne sans se tromper</h2>
<p>Partez d’un parfum que vous connaissez et cherchez une composition qui partage au moins deux notes avec lui. Vérifiez la contenance et la concentration sur la fiche produit. Quand l’information n’est pas indiquée par la maison, demandez-la avant de commander.</p>
<h2>Fixer un budget</h2>
<p>Un prix plus élevé n’est pas une garantie de plaisir. Des flacons plus petits ou des huiles permettent de découvrir une maison à moindre coût : voyez nos <a href="/parfum-pas-cher">parfums à petit prix</a> et nos <a href="/huile-parfumee">huiles parfumées</a>. Vous pouvez aussi commencer par <a href="/match">le test de goût</a>.</p>`,
      ar: `<p>كثير من خيبات الأمل سببها خطأ واحد: الحكم في الثواني العشر الأولى. العطر يتطور، وما تشمه في البداية ليس ما سترتديه بعد الظهر.</p>
<h2>افهم الهرم العطري</h2>
<ul><li><strong>نوتات البداية</strong>: الدقائق الأولى. حمضيات وفواكه وتوابل منعشة.</li><li><strong>نوتات القلب</strong>: تظهر بعد ذلك. أزهار وتوابل وشاي.</li><li><strong>نوتات القاعدة</strong>: تبقى أطول وقت. أخشاب وعنبر ومسك وفانيليا وعود.</li></ul>
<p>اقرأ نوتات القاعدة خصوصا، فهي التي سترافقك أطول مدة.</p>
<h2>جرّب بالطريقة الصحيحة</h2>
<ol><li>رشة واحدة على المعصم دون فرك.</li><li>انتظر نصف ساعة على الأقل قبل الحكم.</li><li>لا تجرب أكثر من ثلاثة عطور في اليوم نفسه، فالأنف يتعب.</li><li>شمّه مرة أخرى في آخر النهار.</li></ol>
<h2>خذ الفصل بعين الاعتبار</h2>
<p>الحرارة تبرز النوتات الحلوة والثقيلة. في الربيع و<a href="/blog/quel-parfum-pour-l-ete">الصيف</a> ابحث عن الانتعاش. وفي الشتاء يجد العنبر والفانيليا والعود مكانهم.</p>
<h2>اختر عبر الإنترنت دون خطأ</h2>
<p>انطلق من عطر تعرفه وابحث عن عطر يشترك معه في نوتتين على الأقل. تحقق من السعة والتركيز في صفحة المنتج. وإذا لم تذكر الدار المعلومة فاسأل عنها قبل الطلب.</p>
<h2>حدد ميزانيتك</h2>
<p>الثمن المرتفع لا يضمن أن يعجبك العطر. القوارير الصغيرة والزيوت تتيح لك اكتشاف الدار بتكلفة أقل: شاهد <a href="/parfum-pas-cher">العطور بأثمنة مناسبة</a> و<a href="/huile-parfumee">الزيوت العطرية</a>. ويمكنك أن تبدأ أيضا <a href="/match">باختبار الذوق</a>.</p>` },
  },
  {
    slug: 'comment-faire-durer-son-parfum',
    title: { fr: 'Comment faire durer son parfum toute la journée', ar: 'كيف تجعل عطرك يدوم أطول' },
    seo: { title: { fr: 'Comment faire durer son parfum plus longtemps', ar: 'كيف تجعل عطرك يدوم أطول' },
      description: { fr: 'Peau hydratée, bons endroits, bonne quantité et bonne conservation : les gestes simples pour prolonger la tenue de votre parfum.', ar: 'ترطيب البشرة، المواضع المناسبة، الكمية وطريقة الحفظ: خطوات بسيطة لإطالة ثبات عطرك.' } },
    excerpt: { fr: 'Six gestes simples, et trois erreurs qui raccourcissent la vie d’un parfum.', ar: 'ست خطوات بسيطة، وثلاثة أخطاء تقلل ثبات العطر.' },
    body: {
      fr: `<p>La tenue dépend du parfum, de votre peau et du temps qu’il fait. Personne ne peut donc promettre un nombre d’heures identique pour tous. En revanche, quelques gestes aident vraiment.</p>
<h2>Six gestes utiles</h2>
<ol><li><strong>Hydratez votre peau.</strong> Une peau sèche retient moins bien le parfum. Utilisez une crème sans odeur, puis vaporisez.</li><li><strong>Parfumez-vous après la douche</strong>, sur une peau propre et bien séchée.</li><li><strong>Visez les zones chaudes</strong> : cou, creux des coudes, poignets.</li><li><strong>Ne frottez pas</strong> les poignets l’un contre l’autre : les notes de tête s’envolent plus vite.</li><li><strong>Pensez au tissu.</strong> Le parfum reste plus longtemps sur les vêtements. Faites un essai sur une partie cachée, car certains parfums tachent.</li><li><strong>Superposez.</strong> Une touche d’<a href="/huile-parfumee">huile parfumée</a>, puis le parfum par-dessus, est un geste courant dans le Golfe.</li></ol>
<h2>Trois erreurs fréquentes</h2>
<ul><li>Garder le flacon dans la salle de bains : l’humidité et les écarts de température l’abîment.</li><li>Le laisser au soleil ou dans la voiture.</li><li>En remettre parce qu’on ne le sent plus. Le nez s’habitue, mais les autres le sentent encore. Demandez à un proche avant de vaporiser à nouveau.</li></ul>
<h2>Le choix du parfum compte aussi</h2>
<p>Les notes de fond comme l’ambre, les bois, le musc et l’oud s’évaporent plus lentement que les agrumes. La concentration joue également : lisez <a href="/blog/eau-de-parfum-ou-eau-de-toilette">eau de parfum ou eau de toilette</a>. Pour des compositions riches en notes de fond, voyez nos <a href="/parfum-oriental">parfums orientaux</a> et nos <a href="/parfum-oud">parfums à l’oud</a>.</p>`,
      ar: `<p>ثبات العطر يتوقف على العطر نفسه وعلى بشرتك وعلى الطقس. لذلك لا يستطيع أحد أن يعد الجميع بعدد الساعات نفسه. لكن بعض الخطوات تساعد فعلا.</p>
<h2>ست خطوات مفيدة</h2>
<ol><li><strong>رطّب بشرتك.</strong> البشرة الجافة تحتفظ بالعطر أقل. استعمل كريما بلا رائحة ثم رش العطر.</li><li><strong>تعطّر بعد الاستحمام</strong> على بشرة نظيفة وجافة جيدا.</li><li><strong>اختر المواضع الدافئة</strong>: العنق وثنية المرفق والمعصم.</li><li><strong>لا تفرك</strong> معصميك ببعضهما، فنوتات البداية تتبخر أسرع.</li><li><strong>لا تنس الثوب.</strong> يبقى العطر مدة أطول على الملابس. جرّب على جزء غير ظاهر لأن بعض العطور تترك بقعا.</li><li><strong>استعمل الطبقات.</strong> لمسة من <a href="/huile-parfumee">الزيت العطري</a> ثم العطر فوقها، وهي عادة معروفة في الخليج.</li></ol>
<h2>ثلاثة أخطاء شائعة</h2>
<ul><li>حفظ القارورة في الحمام: الرطوبة وتغير الحرارة يفسدان العطر.</li><li>تركها تحت الشمس أو في السيارة.</li><li>إعادة الرش لأنك لم تعد تشمه. الأنف يتعود، لكن الآخرين ما زالوا يشمونه. اسأل شخصا قريبا منك أولا.</li></ul>
<h2>اختيار العطر مهم أيضا</h2>
<p>نوتات القاعدة مثل العنبر والأخشاب والمسك والعود تتبخر أبطأ من الحمضيات. والتركيز له دور كذلك: اقرأ <a href="/blog/eau-de-parfum-ou-eau-de-toilette">الفرق بين أو دو بارفان وأو دو تواليت</a>. وإن كنت تبحث عن عطور غنية بنوتات القاعدة فشاهد <a href="/parfum-oriental">العطور الشرقية</a> و<a href="/parfum-oud">عطور العود</a>.</p>` },
  },
  {
    slug: 'eau-de-parfum-ou-eau-de-toilette',
    title: { fr: 'Eau de parfum ou eau de toilette : quelle différence ?', ar: 'أو دو بارفان أو أو دو تواليت: ما الفرق؟' },
    seo: { title: { fr: 'Eau de parfum ou eau de toilette : la différence', ar: 'الفرق بين أو دو بارفان وأو دو تواليت' },
      description: { fr: 'Eau de toilette, eau de parfum, extrait, huile : ce que veulent dire ces mots, ce qu’ils changent sur la peau et lequel choisir.', ar: 'أو دو تواليت، أو دو بارفان، إكستريه، زيت عطري: معنى هذه الأسماء، ما الذي تغيره على البشرة، وأيها تختار.' } },
    excerpt: { fr: 'Tout est une question de concentration. Mais plus concentré ne veut pas toujours dire plus fort.', ar: 'المسألة مسألة تركيز، لكن التركيز الأعلى لا يعني دائما رائحة أقوى.' },
    body: {
      fr: `<p>Ces mentions indiquent la part de composition parfumée dans le flacon. Le reste est surtout de l’alcool et un peu d’eau. Les chiffres ci-dessous sont des usages de la profession, pas une norme : chaque maison fixe les siens.</p>
<h2>Les concentrations courantes</h2>
<ul><li><strong>Eau de Cologne</strong> : environ 2 à 5 %. Très fraîche, à renouveler souvent.</li><li><strong>Eau de toilette (EDT)</strong> : environ 5 à 15 %. Légère, à l’aise en journée.</li><li><strong>Eau de parfum (EDP)</strong> : environ 15 à 20 %. Plus riche, avec un fond plus présent.</li><li><strong>Extrait de parfum</strong> : souvent 20 % et plus. Dense, il se porte en petite quantité.</li><li><strong>Huile parfumée</strong> : sans alcool. Elle reste proche de la peau.</li></ul>
<h2>Plus concentré, donc plus fort ?</h2>
<p>Pas forcément. L’alcool aide le parfum à se diffuser. Un extrait peut rester près de la peau alors qu’une eau de toilette se sent davantage au départ. La tenue dépend aussi des ingrédients : un agrume reste volatil, même dans une eau de parfum.</p>
<h2>Et sous le même nom ?</h2>
<p>L’eau de toilette et l’eau de parfum d’une même ligne ne sont pas toujours la même odeur à deux puissances. Les maisons ajustent souvent la formule. Si vous aimez l’une, essayez l’autre avant de l’acheter.</p>
<h2>Laquelle choisir</h2>
<ul><li>Bureau, sport, forte chaleur : eau de toilette, ou peu d’eau de parfum.</li><li>Soirée, hiver, occasions : eau de parfum ou extrait.</li><li>Goût pour la discrétion ou peau sensible à l’alcool : une <a href="/huile-parfumee">huile parfumée</a>, après un essai sur une petite zone.</li></ul>
<p>Sur nos fiches, la concentration est affichée quand la maison la déclare. Pour comparer, partez de <a href="/shop">tous nos parfums</a>, puis lisez <a href="/blog/comment-faire-durer-son-parfum">comment faire durer son parfum</a>.</p>`,
      ar: `<p>هذه الأسماء تدل على نسبة المادة العطرية داخل القارورة. الباقي أساسه الكحول وقليل من الماء. الأرقام التالية أعراف متداولة في المهنة وليست قاعدة ملزمة، فكل دار تحدد نسبها.</p>
<h2>التركيزات المعروفة</h2>
<ul><li><strong>ماء الكولونيا</strong>: حوالي 2 إلى 5%. منعش جدا ويحتاج إلى تجديد متكرر.</li><li><strong>أو دو تواليت (EDT)</strong>: حوالي 5 إلى 15%. خفيف ومناسب للنهار.</li><li><strong>أو دو بارفان (EDP)</strong>: حوالي 15 إلى 20%. أغنى وقاعدته أوضح.</li><li><strong>إكستريه دو بارفان</strong>: غالبا 20% وأكثر. كثيف وتكفي منه كمية قليلة.</li><li><strong>الزيت العطري</strong>: بلا كحول، ويبقى قريبا من البشرة.</li></ul>
<h2>هل التركيز الأعلى يعني رائحة أقوى؟</h2>
<p>ليس بالضرورة. الكحول يساعد العطر على الانتشار. قد يبقى الإكستريه قريبا من البشرة بينما تنتشر الأو دو تواليت أكثر في البداية. والثبات يتوقف أيضا على المكونات: الحمضيات تتبخر بسرعة حتى في أو دو بارفان.</p>
<h2>وماذا عن الاسم نفسه؟</h2>
<p>الأو دو تواليت والأو دو بارفان من الخط نفسه ليستا دائما الرائحة ذاتها بقوتين مختلفتين، لأن الدور تعدّل التركيبة في الغالب. إن أعجبتك واحدة فجرب الأخرى قبل شرائها.</p>
<h2>أيهما تختار</h2>
<ul><li>المكتب والرياضة والحر الشديد: أو دو تواليت، أو كمية قليلة من أو دو بارفان.</li><li>السهرة والشتاء والمناسبات: أو دو بارفان أو إكستريه.</li><li>إن كنت تفضل الهدوء أو كانت بشرتك تتحسس من الكحول: <a href="/huile-parfumee">زيت عطري</a> بعد تجربته على مساحة صغيرة.</li></ul>
<p>في صفحات متجرنا يظهر التركيز عندما تعلنه الدار. للمقارنة ابدأ من <a href="/shop">جميع العطور</a>، ثم اقرأ <a href="/blog/comment-faire-durer-son-parfum">كيف تجعل عطرك يدوم أطول</a>.</p>` },
  },
  {
    slug: 'quel-parfum-pour-l-ete',
    title: { fr: 'Quel parfum porter en été au Maroc ?', ar: 'أي عطر تختار لصيف المغرب؟' },
    seo: { title: { fr: 'Quel parfum pour l’été au Maroc ? Nos conseils', ar: 'عطور الصيف في المغرب: كيف تختار' },
      description: { fr: 'Agrumes, notes marines, thé, musc : les parfums à privilégier quand il fait chaud au Maroc, ceux à garder pour le soir et les bons gestes au soleil.', ar: 'حمضيات ونفحات بحرية وشاي ومسك: العطور المناسبة لحر المغرب، وما تتركه للمساء، ونصائح الاستعمال تحت الشمس.' } },
    excerpt: { fr: 'La chaleur change un parfum. Voici les notes qui restent agréables à 35 °C, et celles à garder pour le soir.', ar: 'الحرارة تغير العطر. هذه النوتات التي تبقى مريحة في 35 درجة، وتلك التي تترك للمساء.' },
    body: {
      fr: `<p>À Marrakech en août ou à Casablanca au bord de l’océan, la chaleur et l’humidité amplifient un parfum. Celui que vous adoriez en janvier peut devenir pesant.</p>
<h2>Les notes qui aiment la chaleur</h2>
<ul><li><strong>Agrumes</strong> : bergamote, citron, mandarine. Frais, mais ils passent vite.</li><li><strong>Notes marines et aromatiques</strong> : sel, lavande, menthe.</li><li><strong>Fleurs blanches légères</strong> : fleur d’oranger, jasmin.</li><li><strong>Thé, figue, gingembre</strong> : de la fraîcheur avec un peu plus de caractère.</li><li><strong>Musc blanc</strong> : une impression de linge propre.</li></ul>
<h2>Celles à garder pour le soir</h2>
<p>Vanille, caramel, oud, tabac et résines deviennent lourds en plein soleil. Gardez-les pour les soirées, avec une pulvérisation de moins qu’en hiver.</p>
<h2>Les bons gestes en été</h2>
<ul><li><strong>Évitez de vaporiser sur une peau exposée au soleil.</strong> Certains ingrédients, dont des agrumes, peuvent provoquer des taches ou une irritation. Préférez les vêtements ou une zone couverte.</li><li>Vaporisez moins et renouvelez plus tard avec un petit format.</li><li>Ne laissez jamais le flacon dans la voiture.</li></ul>
<h2>Trouver le vôtre</h2>
<p>Lisez les notes sur chaque fiche de nos <a href="/parfum-mixte">parfums mixtes</a>, <a href="/parfum-homme">homme</a> et <a href="/parfum-femme">femme</a>, ou faites <a href="/match">le test de goût</a>. Pour aller plus loin : <a href="/blog/comment-choisir-son-parfum">comment choisir son parfum</a>.</p>`,
      ar: `<p>في مراكش خلال غشت أو في الدار البيضاء قرب المحيط، تقوّي الحرارة والرطوبة رائحة العطر. والعطر الذي أحببته في يناير قد يصبح ثقيلا.</p>
<h2>نوتات تناسب الحر</h2>
<ul><li><strong>الحمضيات</strong>: برغموت وليمون ويوسفي. منعشة لكنها تزول بسرعة.</li><li><strong>النفحات البحرية والعشبية</strong>: ملح البحر واللافندر والنعناع.</li><li><strong>الأزهار البيضاء الخفيفة</strong>: زهر البرتقال والياسمين.</li><li><strong>الشاي والتين والزنجبيل</strong>: انتعاش بشخصية أوضح قليلا.</li><li><strong>المسك الأبيض</strong>: إحساس بالثوب النظيف.</li></ul>
<h2>نوتات تتركها للمساء</h2>
<p>الفانيليا والكراميل والعود والتبغ والراتنجات تصبح ثقيلة تحت الشمس. اتركها للسهرات، برشة أقل مما تضع في الشتاء.</p>
<h2>نصائح الاستعمال في الصيف</h2>
<ul><li><strong>تجنب الرش على بشرة معرضة للشمس.</strong> بعض المكونات، ومنها الحمضيات، قد تسبب بقعا أو تهيجا. الأفضل رش الثياب أو موضع مغطى.</li><li>ضع كمية أقل وجددها لاحقا من قارورة صغيرة.</li><li>لا تترك القارورة أبدا في السيارة.</li></ul>
<h2>اعثر على عطرك</h2>
<p>اقرأ النوتات في صفحات <a href="/parfum-mixte">العطور المختلطة</a> و<a href="/parfum-homme">الرجالية</a> و<a href="/parfum-femme">النسائية</a>، أو قم <a href="/match">باختبار الذوق</a>. وللمزيد: <a href="/blog/comment-choisir-son-parfum">كيف تختار عطرك</a>.</p>` },
  },
];
