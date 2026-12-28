'use strict';

// The teacher can publish a subset, but cannot accidentally import a review
// note, a different answer, or any other field under an existing item ID.
window.P3Pack = (() => {
  const pins = {"f13-02_1":"gEu8JAq2dAi+9IloF2aixIZRYgVDR12tSa1SlstlxlQ=","f13-03_1":"U99RYn9c8laPzl76RcQVfAbq7OtsrX/MHBCOL0o+gZM=","f13-04_1":"3Po7BXblPRu0bfLmIhlBN5sXQ5t9bZhO+E/gSvEw9K8=","f13-05_1":"CA6M201Yxon0djZ8PlE2kXVPYxgfeEO5KtkwsG9tRNA=","f13-07_1":"AMwXAuO0fZijbaCOy1KnIpOQlJWdwd2tkSIw0ROp1iY=","f13-08_1":"VZlaklqWS4LXgK9BywdQFxW5SuoDX0nlm0cbtH2ZY6k=","f13-09_1":"UzumG8Y0I2F4StoPan+EB8cocpHbdhbPICEHUTnOP2E=","f13-09_2":"gt5C0f6NzMZ4QFoVzJKf30VuEgoRt2b4ccIAEWjsjmc=","f13-10_1":"4EI6CrQJZ1UQFBnJipPVG4GlPO3ZNY1aBEeV0y1oppE=","f13-12_1":"IBGmL6RQvJn81omUfC11inOHXFlJ4M0WAOWPjTOpv8k=","f13-13_1":"aeju2BwjBWoOUkVPKG8F6EYxm3G7CRVSdpGqHin+Ij0=","f13-14_1":"AnfW6+Pfbl9UTckgeU5Lg7xXWXSiZ4h9sqPlRNgLTXE=","f13-15_1":"+ZuY6WMkJDKcc+dILo/u23V8bnyyzndlRT4z1zpe9VI=","f13-16_1":"pP5DAFwfw6/zzuuxQ2Isgs8+lcnPrq9K+kBLh+kPYe4=","f13-17_1":"wxdt0qSTaBivcCMwVCer/1wG3xr9eJGHSGIpeoPir6g=","f13-17_2":"Er+e3LOyb9Irln+8HjcuOb5N4L6XOP+V14tXcGL+dM8=","f13-18_1":"CkUfajrcKrjAxSfrL5vql24jqa8cWjMVRo0Ee/BumLI=","f13-18_2":"TNJ3twCraizBGNHLgO9J3438nHR0S1z5NAzRarAOKo4=","f13-19_1":"qYuqPCFTIqC+oXgg1xXRLStoHomd0HZoU2nJbvvmgq8=","f13-20_1":"XdMTTyyruZMAH3lFVhB9zvzw3uQ2j38Ka6YTmfucytY=","f13-20_2":"R3vsw9CSf6lkx6+yg3dOOdYFyq5oVuk0zk5Gwko3bMg=","f13-21_1":"m3FmYAxmfrjWfNh7+JOOD6K9nyOU4rDnHAI3V7BVw1k=","f13-22_1":"l0jzQL6HsCeArDIF1sL0R+zqzkAj2izzrMABTn4B3AE=","f13-23_1":"Trs0FRHAM0UxhRhuBA7XnPA92DarwVhudFGrr8A0a5w=","f13-24_1":"YSjht2RCHkn77Ju9du62mbn16J/gFwN6vY90QskZ7CU=","f13-25_1":"7Fb4sobSw3MJbhXrljNzermp/1qzmpzPtMFGZdvDSRE=","d13-25_1":"W1S/j6+Y0gr7w+3sVAUIp2iyCf4v4mdakaAqY/ZSQh8=","f13-26_1":"d77HQ9oFYAyIoCtx36uMxqjGgvZ0i9lJz6Kk6lNEbB8=","f13-27_1":"0zUvRGBiayisX76ZzJczmdR4HUTUwp9MyxLrWqrrup8=","f13-27_2":"xYl9iCtXI4nIiu+tO9/Du9pXQV0LrwxRdaKOIoBBTz8=","d13-28_1":"OMUSFVBklLMyNv0tHekq6E5oIYbSPeo6p6E4RXN6diI=","f13-29_1":"+SfJOu8vyCewCHWgN3I6YrGjpzv3+my8b63PP/PPh60=","f13-30_1":"WnyMI2NkXgXyczlG+nEJBllMAqTCmWgJBXipLJq4Jac=","f13-31_1":"Uy+WyY20QDOjBpR8NoMj+lH5O8Oaifo6ZcKw+yqNUeo=","f13-32_1":"x9eqxGhZ51q4LZt6+uxwbc8PgfmCp7lJn4GntfOr2/w=","f13-33_1":"LR3LxtVMF49AxDUdtq5gVvtl5WLiIlFWjaykxnvd2AQ=","f13-33_2":"ddF7PkiXsRpYH34KG2liSPTdTeUsrSufyG6TL5437KA=","f13-34_1":"8wFCGO8pMGHay8nJm93u8KTfywILg0OM5ar2hprBbz8=","d13-34_1":"EX8UOFhBZ7W3mEFZMIS1kY2uk7uoOmPaOO3aToE6EGs=","f13-35_1":"6qdEogJNDK9t2FJuZ4Rr7dsol7FcYZQ2fa87MusVFd0=","d13-35_1":"X0G1pC9Mv24LnOZ6+6zdOproiaKQkAUe4l+wRssdejk=","f13-36_1":"nZbinOooxPJGvDZi3tkG4IMMLr9afT/DNk0olQ9eZdQ=","d13-37_1":"edapQV49lmeSy1TKh2E21IIM3NVrC5h10kROJDmAaXs=","f13-38_1":"GK6I4CUhlfVQmCH2KPQ0ShEmUyQV+R+zLQYZ+GHiT00=","f13-38_2":"oDRgGZQUOm1NrnHPEqa1zJ1X/lthZRW0yr2MkmotpVU=","f13-38_3":"d/CEMRDOdnyDgiChA2oFee8lrEsl6cnpYGgDa+zcOkw=","f13-38_4":"XH80GELNd8cdne/6JFDPOQbGO3zFcU0+S9TfMgOSzj4=","f13-40_1":"6P1FqPVvxan6KJBoRKWoesjWuwX7M3I0c4rI1P252No=","f13-41_1":"bs5AshBn8lx6dZmRY92vQOFgMKqZtp4LPDwfJnBrR7I=","f13-42_1":"607fvhNz2+dqK9j6p/mqgtclfyocvNLT0yVqAJ0ccOM=","f13-43_1":"i8BnjttTZl3je09OxDyRzrE70t4q+lKDqHZ6hLhkPyM=","f13-44_1":"xKhN+Df81Y9xAiDLIqEG5QhEQjVcA94pI7BWACE2RA8=","f13-46_1":"JQ0XdBZyzH3KSep3G/6eNUzPlfmbGRv1FvuO9q3DOIE=","f13-47_1":"xVkRahGn49fxNBNGcoCasMTsk5xzpJP942nmjEErZOI=","f13-48_1":"8+4TCs1/O8LZQK04wfPWeXCbvJ/gcWRhStgubgQsy6g=","f13-49_1":"K4Q4HIcdJqtAI6ObNPFl2jimgHZ3KPkYwCmFxkfnyq0=","f13-50_1":"bBjXaUafBghZlEVlHp4LQi9lsQlbXkETUbIWivRaCcU=","f13-51_1":"L0GRP9l1g5YQpi2hKeDm+WFmDeHEhsOp6uBnJvWzBac=","f13-52_1":"QrsmNS//IAuTVG9s9f7aPckGMBBLB+rDHjUEgxD2mHk=","f13-53_1":"/xMPnQGj+KHYk+It8a3RNN5FCR+Xgin/Ogau3ecGIRY=","f13-54_1":"NHyvj43wmxja+uBeYHpiIix7NMNgpot8ZIxwlxZkgP0=","f13-55_1":"kuSZxJh9cn3z+vtl2K7DTF2xO92YZPNZDbmiCtj9yHg=","f13-57_1":"KRJNUSJwgb+BRHzQo4fguIKiLM0fOWgBp0zvYOoRIJ4=","f13-58_1":"N1Tra7dsKxg7vxMsrBMuXhwTtet5taogFJJTu/+aCAk=","f13-59_1":"xyiJzScSJFUJgDSngm/zzdAbndiGUhjOda4bm+EUTaw=","f13-60_1":"cbPS5UK0Ld24nWPiOwCCyxTf+21BWHexuS//xzE2Zic=","f13-61_1":"NevGtYCY9Qi96p3VyK5Mezg6KrMNZ8NGqinIhQ7BD1Y=","f13-62_1":"GJ0LaMUUtsO0V3VmNTZRsNAqaoUV6D8mCSlkFnGkKeI=","d13-63_1":"r8N5kmOL5EhCqabFbVx94oAzd9wqc1QUpihFktF8JQI=","f13-64_1":"oN04fzugjw9JdVsI7JV1n5NqMCJqJaWGHGi/ERntRf4=","f13-65_1":"Haljq3Re6zAVwc3kUryq456wP3nCV0XMj9qvVB19+vY=","f13-66_1":"uDs6eApWy+C4LG9EIcIGAyaWWAHM1yM89GkfaeRGSTY=","f13-67_1":"QuQPfp7vqDPwhYK0U+xsx7/m6vnAF5H/wpJpu5yQxPg=","f13-68_1":"kAmLHFJcEL5ThF5W/nelGuIQuc/rg0YizZ5NxGPTiXw=","f13-68_2":"ciPK8++bLD4n+oBvwPKW8uW4WIPJljlzVkAXj+xWbFo=","f13-69_1":"sojKcVwSC/8l8t12M0ia3eib4XOE08WN4N0CNhoW58I=","f13-70_1":"Ud/Au0NT1CGoWQcR6hG+nXk76dnslQx31S7DqLDGTK0=","f13-72_1":"/phx+dlNtWZCD/rYVuSU/iuiodKZNVp3oAmTLeKdBA8=","f13-73_1":"QRpaISFzlp1LMUt9txdBjSCdERr+Qz7tv/l6XcMZAR4=","f13-74_1":"ZAJep17Ji/2q7V3RWCtT1E8hPP3damW9phA2IWMIQx4=","f13-75_1":"MiVIEhbwbmoClkgKN9Vlx6h+iCYq2dIXFMlrG+w9xKA=","f13-76_1":"M3/Pixq4VL3y4z+kazZfsikeAN++ByNF9MmqMRwY3Bs=","d13-76_1":"ptgSGZHGJj7VNmiT1XdYx1vI+nIgZQsMnLJoYw+C6sM=","f13-77_1":"2E1o4mc5btO4IQwZXhltGtrXkRJfANiRdVwgId0Nqok=","d13-77_1":"my2zqM6mZrOPfH6apNYi8CRHGSrpjd9dZx6nNrzbejk=","f13-78_1":"AlYdDcAMclkHpMtGfmwJ9Yk5B8Zcb0ijfIXDbB7kyMM=","f13-79_1":"C1HNBRnEVKFZm5HtLDjJf8124K7rnz8o1ww43EmIOa8=","f13-80_1":"qU4t2xyjulsq0/ts5g9Nx9ZRyVyDjsn/zip/ROkp4oE=","f13-81_1":"YxdORPXoolsSUq579ZEMwthrNX21zQ6gM6xDCCzTfQE=","f13-82_1":"DOKJoPnUVoPsGLNhN1b9HyRBgkgtSQAg8uOs+z+G7Tk=","d13-83_1":"ZZfs422xm+/MERmfK1e6aMfNvulqn5G4FMvngd3Px8I=","d13-83_2":"ftr7KuNJYIk16DJf3k4RBmS3hSoR6AmGH2Md4QvsM5k=","f13-84_1":"BIG5AZ/kviFykeCHkYPyuu5Y70Dc0tP382fxRI/RMaM=","f13-85_1":"g3HM2AtEoQIUwmooKW2KxZ95mquNWrb3LUQtAylRTQg=","f13-87_1":"ji2PLVQndQ+Tt+5ALLwzLZg7aLfGiwxbmGnxfmx1mFo=","f13-88_1":"8Xm6dBXj1A+fJZM7rQvozd2EKFhUi2czfSlD7oIFtVg=","f13-89_1":"xy68OXCLyCvcBR2tt/o7bsK3T+23BJvRgF1jXrWiORE=","f13-90_1":"i9gIRC5EwG8rTCjbUPA79uO127x/kRIzMHJhOiBM1HU=","f13-92_1":"IWk4x1MGhJslXOiLujP07orr7J1JpfCYXBbs2lPUuuA=","f13-93_1":"4sIe3difNchhANavxyFAbwzv+SV/TZb1/FrzW8ObHTY=","f13-94_1":"mhxmgfLUgRyppeoW0EYVi44+zn48cPRNVhN378ML9Yk=","f13-95_1":"RlA9hRGGk8e8iCZ3a0MFPMYLj4UfIqwD0VfEZnnsQ9A=","f13-96_1":"7y78tTIXHBN3197xiAO67dzhDjOp+qkx77D9b6GkBw8=","d13-97_1":"M+wPcEiwZ44sdQ+buagTraL62QMmpx2DmcUsZLYq+XM=","f13-98_1":"fkeIuXnEKaXkwngT7JnPKE0fm8EhyR2/RD5DC0fNCpk=","f14-01_1":"5XW7pW0xLC3SgkKq8zS0UEXsjXcvKESJZI14NWwOJTA=","f14-02_1":"Hw4lAjyuUJZ2Bc7QIEtLWPQD2L4h1GwLIq/OGOzVXsc=","f14-03_1":"NFcMQOxRfGAsmklPQdRndEfRrnND30K8ZZxbQ5FmmZo=","f14-04_1":"eTmA57uTAzkLT257zeZsBN6KSnbqXBcFiadargFqYBU=","f14-05_1":"astj+GGtBoFGdUbv3sC/z4JEvspIc22+KPsVKCt4sT0=","d14-06_1":"i+m1mz5RkDP0TCPEYSLY5zNO8L7mpRpgCQ6TJw0oJJY=","f14-07_1":"UX5mAhir/1RV2zaGf3llQXM0f90ZYvqTR6Ofb9Fryqg=","f14-08_1":"XYqsnpvERVSm4ASG9Jt9V5wVrfiIzDG8ohIs8SC511o=","f14-09_1":"PQKg7YdK4KmqoAEq2+yngxHaJkgEMOdSsFDNjPohn8g=","f14-10_1":"ZtHDRx4lSi+MsEK8+yZqgdPVgIWXukEGbnjGPhTAXYM=","f14-11_1":"LHKhp0Qm1cla18H/CFaVffrnXqxYiIcVBXpA8h9gR3U=","f14-12_1":"xNo1hzNhKPJ+elRhF7pgFlUrLadQGubiJtDqIFMSIj8=","f14-13_1":"jBi6JDtyze/l1uxqt9hOsX7Yd2XQwc2XKOB7H3B2LRA=","f14-14_1":"FqmOcwIlPL9DTFvBrc+EejpRjXql8KCsOPseUf+s3Aw=","f14-14_2":"tqYSkpC3O6nW2WhC8r9CDpDM4T+XznGZTlrcPPHNpbs=","f14-15_1":"V2/653u4yaVCb5Crcvx8E6cl5WDtUjgA3a3xdX3Kh/w=","f14-16_1":"ppJ5BlYnidYN3JArV5s4e4Vag0jny2a6/d5kjCqGILo=","f14-17_1":"6i6Z8uVpzljx5i5kSPoXnOg4v01C3dwJwftXZMqVeV4=","f14-18_1":"afTW9OyqyibUYyxNNXhGDZSUQnNwIBJCGiFi858mnA8=","f14-18_2":"l8VaimBK4XeIaWh0wDclDGL/2VvxkyjFU4v9XbhyAm4=","f14-19_1":"fTLlI/ANS7br1mMfTLDfp+MBWf/qgQFfy6BpXUGaJko=","f14-20_1":"AUPut5lW2thsodhk09XwweH64fvM7uUiIHcGvtoA3pw=","d14-21_1":"FaoxVfQvwyLgAoihcOvc5HssCgAIttNd8htlusvgfl8=","f14-22_1":"vjyAeiSoO1UWyp2aCJiETNo7WWTx6n1BBm89hhQTcTY=","f14-24_1":"NIiq1AUu4FSuEtevIImz6U8kv6Neggej+kpfm9jWuTs=","f14-25_1":"VhtB/lNfNZo1oZOJ+LTMFfmaS+WiqqpRB8uWsbbPlG0=","f14-26_1":"oNqtTjsQErcTm0tK/K2Utt8+oa2QtIGUjRNqLLPY2uM=","f14-27_1":"2Y013KR+AbRFpigEYj4t9BdDEhB1mnM2OwpDT+X6458=","f14-29_1":"Vo06Con4+s/Gmrcztdhv3Z/Y0/z22ollGv6+wxJDstc=","f14-29_2":"+/UW3lHDNE8Zqte3LCO85o2mwQzTzwAjMFFaYUFvwEk=","f14-30_1":"BrgKVmJeVK3+bfVy959McO1W9/Hrt+jJHyUGfSUUkac=","f14-31_1":"jKoWzllNvuzjmPqHvPh80l0lpcM77nKvJA9UWRF3AUs=","f14-32_1":"BMJPAnCIMTZaK9iuxQIY924UvftF8JCnd62tIoXcCms=","f14-32_2":"gLIp7mS+WHzaISsOohwguRcyXIphO70NGo29T9Lpn04=","d14-33_1":"dqyRjVWibUKxAXCYPoFOjmM0GtNax/vjIAEtlbDG1D0=","f14-34_1":"YV2onStSU4BO345n70nMbTLp+urj6MkFYj5flw/mi7Q=","f14-35_1":"DDulgkKdsYWGTMjpCI/F/LF/oLWsDhdKmqmrJ9dHzNg=","f14-36_1":"FmWXybJOP43DCx7hEmF9zc99Ne3jD80IqeYQNQpbYFs=","f14-38_1":"/1m9nbQoSbNWk4Fr5f8lnMWhZkoY4sxH65my6w/Gcbg=","f14-39_1":"3FL+9AeDoYYvDGXAd9jzOIBrsJF+M/vounwyyL8PJeU=","f14-40_1":"Zv2ZFIR85kwUpqnj1TSpmy9D7w/auyimGsBf+ozpEBM=","f14-41_1":"i0PqoLcfiRIdL0/fuLQVZKlik6j5YOnSXJdIY2zEMx8=","f14-44_1":"rzfyuNspVVHR/KP2fYVUBFcrHJWUgK4wSvJ8Yyr9Gas=","f14-45_1":"ybNzwsoW1ksPMXLrqc9T3o5OP1erhikD0ej1/nkYpiM=","f14-46_1":"JHuMCL6W0uhJMWD3WSe7nK+OfN66gooCfFJGU0Oi2N4=","f14-47_1":"nC/Cz42e+CGRE3WjwZfy6S1ISnICud6JqIPaotVLr38=","f14-49_1":"eCIMxSOoBJFd2bPL0RPLro/EpWd9tinMxrccSc76xvg=","f14-49_2":"lell4txHrrhGBA6fpot76xwOvWlRNtn/8qvRDNNE/wA=","f14-50_1":"HTyNkEHKLUJOZYoJkQT41r+NhBu0P+60FI8ye38BNbM=","f14-51_1":"o2/p7x84KoFFp0RIQTt201S85Y5vWMabwVUiUNGr50o=","f14-52_1":"ddvIGBbyCVoCKZOSv378IYLaWkVR+1OHzirYLb9hHqo=","d14-53_1":"ocNk/wCBW5yxCJZzEaVQBGonXF34ZMetB/8DbsyL6XQ=","f14-54_1":"dKuczao6AQLrR0cTHTpjjioQkiXF4Hl2L4/jgTM6fEU=","f14-56_1":"YAK4E5xNGrv0A6/s3BuZX/LPF+ijbKogcyneA4FcFlk=","f14-57_1":"g8+BhObsfxJsDMRa1bkH4PqxcozIczTbvpvV7iiwwos=","f14-58_1":"PDffdQLowOOaxIUrnfEMlWfQSamlEuaT9QBy7F82R0o=","f14-59_1":"rALeaQj8bdfpFEgcQydYfygtEQULD87Fkgk0XthQ/cI=","f14-60_1":"jHO0dAWAF0uIKL9Qhl7x8Ki8nKkpxKOcHPPJypjAk24=","f15-02_1":"uKvEtqG/m8JrY+HwdDthZy2hRxvuE6k6k9QQa/RR0Dk=","f15-03_1":"NFKE1gokIBCf/epxTAWqmoWc2inq021tnqRpjspxIYQ=","f15-04_1":"aY9SRBN4q3XW8QoNoUUZk2OyWEecoRlIyeDYzq1ZrXo=","f15-05_1":"EosTZFMMNxwKSyKY/9JSwQ8WnOXL2kY8RINpIVEVOFs=","d15-06_1":"Jo4Fv76CMEADJ7DOA4Ov9lVO9XnOkXkf+FSYhPu1lZs=","f15-07_1":"oknV9wDIkmKCbv9bPCpYBK1gr8gTNDkxXHtdFc4qr3U=","f15-08_1":"IQHA23KMtqt5BbMZ9dQaW2CRd536uS52CovAwMqfiRg=","f15-08_2":"LND6Gpq29eNl7WMBnppICFQ/t8M9BjpRJhwNw4dKxPA=","f15-11_1":"V73ygSy5STHBucmY26ThLp0/d45Hgxp5R+yOZmYRi0U=","f15-12_1":"ujLXMg0uCBcmT1WG8rzK6uO3t7JN15QwdevOQOn25cE=","f15-13_1":"V7rerg1xuoSDpnPgzz0IX3QWTiA7BblXnTEGOGAd3ZY=","f15-14_1":"a91i7vC6VynRCl6zlRyx7sv+/MoPqtwbexoZ5UMrIfM=","d15-15_1":"LyquRuum2n0035Q201THVQ8gGu3GMInXKUZ85q7njyw=","f15-16_1":"Aanh9lVZ9iSswEw0uyNWKYugnHms7bdYhnrbMlLpOSc=","f15-17_1":"WaoFwo/XXcserIBvivC7BKpIN1iRCdxJmXllkEfd0hQ=","f15-18_1":"3FHNCX3hAO95HIKwlGHu3x8plOFmGDwfY/4jZyq4RCI=","f15-19_1":"3fTP8fKkyVDGn7v0WfQOeeXi6oyMHdCkQyEWh4cRvu4=","f15-20_1":"EQWlTHwRksYtjcdq+n/hKKQX25WmRRGigZ8ge+mo8Q4=","f15-21_1":"VgP114o8T4pnrx8d7Fuhf1/H9GLz3U0dww71Zc4eMY4=","f15-22_1":"MHTtNW6zRH3crAsRVKGcxxwgdI08MSQZfdPqJzzi97U=","f15-23_1":"/7MNbwjZCfFXDTop+XH+TVwI14ml95i3Oath3tRcgPM=","f15-24_1":"aYby14S+NMilFVgNnjypbZcfT5OkkPmJskITDByVhKs=","f15-25_1":"oszFUUpm0fUcCdxNWltg96Oi4bAsyY1l1uDBZc5FsF8=","f15-26_1":"02XNlGMVDju7dn4mfIvkBv0YwghW8lUIAe3koAnYdFI=","f15-30_1":"99Y9SYMJJbo9bodQbDzZdAimxoe3ST114xavn/wpKRU=","f15-31_1":"x8zJL/Uqgsa9sF8hcVwJuw2wW0rzdNVB0gUseCaK8mY=","f15-32_1":"FWaEs7n1WLSjULffQUjTnPJLd85eqz8sW/fkeFnr2lU=","f15-33_1":"UnxNel+fuWjx6448syZXS5wIhrnwqF5i7ulCcqvyZOc=","d15-34_1":"hBKQAlAeDTBf+7+zDmBWhoLdsodlYaR0nD+r1N7krMU=","f15-35_1":"QAUS/dyT1JDYdb2Iagy1qTxSAEGOunHT7dlrlB3pdIo=","f15-36_1":"glSfIxJlSkqmraaNDACdb2z/4lkqiKFOmr1+5NbqptU=","f15-37_1":"hkKbuIzcTHgRbhG+q7jCH5E0RxQaiFjQmvHqwtmRvVA=","f15-37_2":"A5xaHKYssMA/fThzfJ0QFWZuIfj2HkDjNTAYOb2HyJU=","f15-38_1":"mW/Tej7A2pGrIJ+UdgU1D0D/HnGV0duQwXbEeEe9N4g=","f15-39_1":"0fGhtI+WZBTPiTCNhWeuO0zR7etcYUR8gMvMhfVE/n4=","f15-40_1":"/JqPohKJB3XuV6C/Izm/Uo72ZcbHBji/gssS/9UuqJs=","f15-40_2":"pJUWMYL3SFrEAefDZGfskFFlUO9r3WubDS20nDSn1DA=","d15-41_1":"ps+gwDNQbuxQD49i2YtRY2mut6Caig1VlkE9XYuSCdE=","f15-42_1":"HvSH2sJtBAPJhKpqKjlBPPyk2t4UmnrMqI2dim6Okk4=","f15-44_1":"0x7Rwxk4GtG3x4uvScIXeW/UwFn8xDYjsxmXbCZMbYM=","f15-46_1":"2EbNANSf2SXj04UyNjZTBpiW3rHZhD56Q0WZQivItlM=","f15-47_1":"lcCXm07oOcnL2ydT7C/bt7tf+TVMP5a6Thof7RAy//c=","f15-48_1":"Xk2gu/JT799VmwxstLF8c5lBkC8V7ULSk5dTrWujLKk=","f15-49_1":"AcGBUFrxH7Aw9Np1A04GJcblXVX5sIwPisBCo2H0lfo=","d15-50_1":"hccdOzGZS61blxL8+gXRDB0Tc4lpY9MljrRFgDa8lqY=","f15-52_1":"vra0IwYH3w9ptQ1mwsfe5ufHJJqZdExbnnnKSbD4FbY=","f15-54_1":"u7XWaeqlWU6j3y6V4coKIu+qAl4olc5AQbj0KJWz9ss=","f15-55_1":"2puip9V1cllA6ecaHJqVn6pdKiZQRj5V/mN4mN8ZPcg=","f15-56_1":"wG70xiduReE3Bgtsa2SIbDeDnuXkId8pq3IAU+yGJj0=","f15-57_1":"MeSRl71LKOxMQr9dQl3oCpi95rQg4YynF5qk4u/UYhY=","d15-58_1":"1NWlihkqgfXjjlqsm39iztB6IJ3zztjcszdrrRQqJJI=","f15-59_1":"889P5nIJaT/tDcfbnCir7/ZdZbKW+hMvGzkNY8K4KIw=","f15-60_1":"Mlf2yv2tRdp08OiUn/QMgIFkuvlJPFPWSQO0C0WITgU=","f15-61_1":"fR86IIhgCOY+EJxa86eIaocoTE6J6CPKJdGao60Xywc=","f15-61_2":"v09lvil+gd59y2+aEnoWTQcNA7SHpk9FbJI4gmylTTY=","f15-62_1":"qa1/IvgprKjmBcR8YPIH/y95JWMlo18drDJUCn1wDoo=","f15-63_1":"tbFj6W53Uojc9PYNBePuZ/3Ej/Wu/jnlc152E+Ra80A=","f15-63_2":"R/ttnICU1pPBwNxWakBMOP/BH0CHKhu+mastTSCOabU=","f15-64_1":"rOg5GFC9v/lW6nQrFDxjJmfYEKO81ZmHI1rt/SOwmmI=","f15-65_1":"8Uz/z1X38VLxbc5rlZEb6d5Lw7X/ajv7LOBNI33PGEg=","f15-66_1":"Ef98LePi4317GCmpNvB6NVt429rJNvKaLRI3iMhFdSY=","f15-67_1":"mnehKXnbXvYCIrSeZZd7gFtZRAsB5fr9HM0e9VDvvoU=","f15-68_1":"39h8hq5v5NNJBB72vCGkqZ7iT5sv/f8SB1iJwMzsgkE=","f15-69_1":"8fECjNi5+Q/FMpex66yNonmUNzdLFyMpDJ1Mat12FG0=","d15-70_1":"HF3RHyF5wpxiRmgqEEu6sWD7PxrtZXancKcrPOH4Y9o=","f15-71_1":"ZRwSj6I2NbvqmZFvHNLL48YK8HPTvXT49hTE2LWut8Y=","f15-72_1":"AWL6XcF1bMJiEIwxNnGg7hQnkhHiJPpUF9Ct+sNKbI4=","f15-73_1":"GWRBk37M+3DMomo5cGUF1IGqHlrlKbE+KQcLZzZOhSg=","d15-74_1":"SaNBzo9PX9wfVjgtwocF6Nx8+U1jEsOGSq5sm+WL/t0=","f15-76_1":"cSdk1n9qzRHx0yevsidqqbOBG6Je+tHydgodrieCOT4=","d15-77_1":"u9ZFfIia2wgDvMIJQQnAF9nnd5y/FB5JQx/+z0ZbdBU=","d15-78_1":"WnuKC9CBzYaWAiMVD56gNfftX3mc9b9GkPNCjyqaduY=","f15-79_1":"wfhrEDiWrP1+VwqTW3EAyXvJNxizndg6mVsKQdD9zy0=","d15-80_1":"z7bhMp+kEDF4EQU2WAkNES62+hdqgTuqbbV6NBZg3/8=","f16-01_1":"LDb+ykNfm05tCr/FOW2iloZmMcO6fFk/gXGe2o98470=","f16-02_1":"ke7k2CytrOwKWB5gBRSMHHA/4kQhL1mrkDIST1z2koc=","f16-03_1":"fEFSJqu2BAitPfkPSKWmrKKNRRBDOz9NWAZSOxnW8K4=","d16-04_1":"rD4oSOzK8tuMsX9PRXIvSaElLY+wWdAZoTiGNxKgRB8=","f16-05_1":"MbHNQYvKF465fk8L+JTmoRB6jEjtLtMDDaakTqCQOic=","f16-06_1":"6TneGILXCtqkXE+/Rquc6tpn7bMaakZN62tjhuS2HBk=","f16-06_2":"/PNdbNq1CxzHBpJ9XdcAfWTL1sfabzvnpmp3tQkLTHs=","f16-07_1":"9sTzWhqcRuik0w2henxBHgdSKMmFKIarFw6QTYqAmyI=","f16-08_1":"fEVdZ74MPdsPivJF6xlyb/Zdjn7ElyA3zawKdYL0Xzw=","d16-09_1":"Hn31YN1HrPOfmlKnaJIHDiPM+7XJJ76QnliwbohmXWI=","f16-10_1":"N4jYvkO1kp1dGfeYoomu7Cca81c6sPjtwk1bbxrZRpw=","f16-11_1":"yQuotcQEQeVjC9lwVY2qkwhWh7OZn+kJQztfP2ilz8E=","f16-12_1":"hHeH19JK18UFRmpBS5sBwa0NMZhiQT6+PU9CFxU6x3k=","d16-13_1":"wEmXoBiFwh7yj6Jib2LMBTVjearD4A9KicSDUPpA808=","f16-14_1":"zjFbpgnoYUxkZjGcQPTq+B1egKE3ZL9sHu+BpeNKMUg=","f16-15_1":"tfEy6+ryApIT2nJJedyoOcyoC147Ydfcg0E0dSlNZdQ=","f16-16_1":"itZtY9IVWW/tWOT+835fOa43SF+LfN/LfOuRy++FXnI=","d16-17_1":"Woq910iIRLxneUOtm+NADMPVQ0LsKkoLfoXG9+oGV2c=","f16-19_1":"cEaQAMM//pnHG4Bf4GF7uOQzqjMm5ETOxoEnzry8F5Y=","f16-20_1":"c+9Mpc6xw+IvgPAuUFh8XxxxemduLQMTHgm9F9wWzFI=","f16-21_1":"ouEl3PxgyhiTh3os3wdkb7HIZpyy/OHTQUHkvI3lgrU=","d16-22_1":"wRqGx+vLvKQEkStK1ZQjTd7J0vThAgeVCc656/G/jR0=","d16-22_2":"Z1n/lZSvtYplVuL/pVMXYF96yfM/9j1LfCpOGV4kv6Y=","f16-23_1":"WXd+gRqzRGYwnBzxeHog4UJkm/6erfn2svwoo3HUA88=","f16-24_1":"QSoVS6mNqYXznXYblItoYOtJq5tR9cFsM7craEFKmnI=","f16-25_1":"363eYs6e5i+/dSvVtN5+yA3ZOf5OSSpQPZuu7Swqddk=","d16-26_1":"JQYiCsQcK+oIFFDFcYS7ajsGE/Gy0kPzcynmgMg+Zys=","f16-27_1":"AvRahUbkgt/JPWUvpI/HfO5nwfieZsmTh7gpKXSWL90=","f16-27_2":"unCRj+a/w3ECrFn38LiMzZryLm3HMad9QC6RuV3d5OE=","f16-28_1":"Ns95hE+hbYuY7qSK/e3LmXu6JVIalBFsOe/4SzPmoeE=","f16-29_1":"JHsmGloGYjmZe5LvH2MY25jJQUzD2hrfDCfq+yGk0XQ=","d16-30_1":"SW4lwaP46j9paz39ty91ENpc9q7cQ3VwYNGp3KQNWm4=","f16-32_1":"n/CFssSRv2SEwdrXRcBcx/anfQWdMCE9171zKvjDmkU=","f16-32_2":"T4VQ5uCiJYIAyftRVdTP5S1pZTC5rbxpb4i+36iVE34=","f16-33_1":"gBEge0eaQ6L2Qp2Q3qLpwI0jDg/QkQzJXzHMM2XCuG4=","f16-34_1":"T9vqIJ+7LjD+E+s1n5OoXZkhmbcUD1YSnLKdgF4YRuQ=","d16-35_1":"UVMAbVgjFIbHdRziRFM5pkQPIvRX9MAw6RSgEvXoB8U=","f16-36_1":"QT36WavPtymVoJT/eyFVskpzc82WOt9Zb22FAQ6wFwo=","f16-37_1":"qI5Q5OrYQ8aJ2K9S7Q9EswoYYFM44PiUhkc6rebKq48=","f16-38_1":"Q8LYgg8ZlX9tKvrhuueGyrLrY/5w1JlCDGk7r8rdOtg=","f16-39_1":"D4CJuHv8br4YiuemFix9qbah0cyNKrhFRQ+Apto34Ko=","d16-40_1":"X3r1hVRbAp4NKT6QFYpzjsAa6IqnUa0NkX/gb4oxz1s=","f16-41_1":"BHNQiCDmMg9GZwSoaKjJ+M3V1rS4Fo7bD2CAxlaXMEM=","f16-42_1":"PEhX1THkQ/5vsBMXqd7ZISpPTsAIFXINwix8oAN5cbM=","f16-43_1":"3eWEBo8EVLUq1YQWQonDj06E/eZdU+UtKihceNdNcwM=","f16-44_1":"tXSi2yYytIIYp4N4FsaxKzs3FW8SjUvP1H2cV293ubk=","d16-45_1":"z6JMNEbF1rF8aydKhG2VgQLZ2x3TJHUHd44bxy7SgK0=","f16-46_1":"f5qygflXezd2iKMezGWJIFq3aYxdYWz9RYfpp3nndHs=","f16-47_1":"TGph8Jj1pta25vgAnhJTtA0SgjBG2/rCvSzp0pWYfp4=","f16-48_1":"KL7vbofU/ZenQfr4IvacloCRsGltIzgAGqKN5GAircA=","d16-49_1":"kMXJB92kq7SUk5AwIpxcoCcNNdo9oF1ZV6ujLm2Xl+A=","f16-50_1":"yaR8z+pYaUWzlEPANqIucau7mc3feNb0rr52hVuByKo=","f16-51_1":"2dNgqtS3eCZD/2ETWdpfEAd8wOw+WMwXpMMQk3B1QNs=","f16-52_1":"iY+1pJ2OZ4y/HfBhZewiC9SNfZXJ0JaPvb1aTKQQ8lw=","d16-53_1":"zApY+Tf4uOUFQupDnA7a7qPmJE62Zh0cNrJN5K05nQg=","f16-54_1":"eQYE46m7W34GAt6HQsJowTYGsbbFwruYjaf10BXV9Sc=","f16-55_1":"wcI/kKlrFSBlfRESmqm7X6FdywW3iAsFGMjUxNtHCqY=","f16-56_1":"q4C1iNjLg3qWfJSAU8PllxbF6tmDIa1VkoP9jGFv1YA=","d16-57_1":"mPZSIc0G3k60t7L++6fk8EV13wOEBliwJyG2Ik/f7Fw=","f16-58_1":"nTMLxejD3ri5mVn+z+rVjThES/TKbXufM5os0Q+3880=","f16-59_1":"XB3pnqIK+SpEEpwMjO9+UaRd4wlOodTOHc7X9NMqS9E=","f16-60_1":"cFVQC1HRyJmWvkMZwGCML+K0AM+1JjYJn/KGZpLKCS4=","f16-61_1":"ocJRTP89/NKHAkIhtWVFzKX4i0QW6c1GQkxVIHS0mJc=","f16-62_1":"p49Z8SptvarWqDCSwLjGfN0VyhKvwcehAwrLtauIe6M=","d16-63_1":"ZuxIv8ZdegdM9pJVOcN/PKbzuzraA+x7rU44kNH3p0c=","f16-66_1":"NnGBN7KzlwmUZeAgqFnHlci3WUKACo4xvQdyzDVFFmQ=","f16-67_1":"Z3UZ5Z80DE3LBSmLKDQy3u2/r1MbcGU0sCsLI+XFLmI=","d16-68_1":"596fZGNGSMQlQQYjQbzmaFhePSy5pSOJv+PY/0uVkT0=","f16-69_1":"dEF+fPtT/FwSakTj8oUjQGOwy1fQUqahdBG6DsqzFZ0=","f16-70_1":"leZaTmncA5RJG1eh5rPRYCp9r9bueldo7D8N/0rD5Oo=","f16-71_1":"LBS+rlkd0yuD9LHyLkdxHfZ6LWqhow7M3vZW+/Ofer8=","d16-72_1":"aU0EzLdzacPZmWBeJ9+Au12OXLJ4Loy7zNFdPUgFSvc=","d16-72_2":"d7gGpCfv7MZWfd4uEw/drQmZQMk8xHVta8wDcDhdvyE=","f16-73_1":"URha2gm6hdBaa3LjaQSMktfWNyBCwiaRbXkCSrlCrag=","f16-74_1":"yGqTXkK81+856/pHdcC0SkhFls0UxFIBhza1jarusl8=","f16-75_1":"1+2Rsg2M2LfhyuE6aR68F0os0ns52nUCiteAhzPtCI0=","d16-76_1":"PoqwxZxKKoqo/sPuIG9dRQZGrhEKfh1InfFy2NkNraE=","f16-78_1":"gIA5UyU3cCH7AEe2jnsluu/NcPVTAYvMCSk7J+98I1o=","f16-82_1":"H0g8cazy/5qKR592nlqmQ4EjFGoi0S5LubO/1DJmQzY=","f17-01_1":"FKQIK7+X6whWcXQp+/cE/ZMXJvJ27n0ascxWfWAzmKY=","f17-02_1":"pczg1Bq1Tej22k1GFRWK8NCxHgYMYvR3GqbBEc8kYN8=","f17-03_1":"26mmL42kgW/l8sQ69QGBaQR0v/jHimLShi+2qiwRTPw=","d17-04_1":"6idn9q7YYsqzgaSYUEhbPWetKHWrkbXohd0/PYmnjew=","f17-05_1":"WfROME1WHmwEeFm67w75M90qMoKbdZa62UvoFBjuI+4=","f17-06_1":"SHU28TWo7Nry4+yUwPpR4RElswk0wTJf1Zgd2Xdett0=","f17-07_1":"+bbza9uTNJ8HwPUD8s2Mho2i8qkYKS5HKoQ6aDtpow4=","d17-08_1":"IRS653Aq+afl+TXRYZYMsAKQml2i6rabDCExQNQze4Q=","f17-09_1":"ffOnifGLk3hqxYcZmFaIhsBwEwXAK5OY0QBYtkiXZ0U=","f17-10_1":"7AyS+h3MNqMlYjyuQM6JR/JBtdpt49kM7jt96c/ZYTs=","f17-11_1":"iC84UCi7tbKJijgOKN8IPYkqviWEGRVRoyEOtHbH36c=","d17-12_1":"o25YmrSP0/YUZ6c37CX7mjC+KfZ0yq48zQjZt5tIItQ=","f17-14_1":"tLa1cwgsDwNaaxxdN53DidUqKhh+BpqNVl7rWBpRIOs=","f17-15_1":"qqO11iU2sCtuVorHWrAZ9dp0MTP26UtoiQ8Dew1MLuI=","d17-16_1":"ScoQu0NK3KbqPUN9HoiFfd6vo6pV2Af7cEFUMmoS6sY=","f17-18_1":"5KqpLjOol7094GFytWt/RCLJKNak2IDC+qVRV/XIcbI=","f17-19_1":"16Oo/vxK5vKsPx8jY8aUbmT8BCMyQ8bzbRzvkeTvizo=","f17-20_1":"vvlm5ZuXPZ4FE/QFi07R8lC9m0OCoPS40qa1VHMfeoo=","d17-21_1":"Zr2UAFJewkf/ncUX9migmNEvpBd3vAx1jWQgKJEQ9JI=","f17-23_1":"B+3JiOzhEgefTdDHaZ/20MHY6CXj+TEupNVlGmTRwKA=","f17-24_1":"6fRfZltk4hOtngdc0gsssFFoSYBOGfuaIaxlcUv1HtQ=","f17-24_2":"DDj2XhrZMCgSGYgQw0qtiRGv+sTKO3c0niKJuUK+xx4=","d17-25_1":"e9aSVQ1GtGN4satUWyZI/pFzkjrFNo6/SaLXu5J7lo8=","f17-26_1":"0sSQ+Z8zQiZPBltbhdwBaTTbFHOBMa9rzB8m3aBb/d8=","f17-27_1":"t0VN0HxrhtP/bVEnxqxAdqs8OaYzOp/CQOxVd8gi2oA=","f17-28_1":"MS9lEs8NPGyZrVsmvSDiuLwVD8gXbjKx8QBXzHVNVow=","d17-29_1":"dEhRSCd0h9GtHvCQ6T2tAzTziYwGxixvzoMvcxAOARQ=","f17-31_1":"A3/Eznhzex1vV4bgI9CYAip4flPQwobJrYqyYSn7PHw=","f17-33_1":"++WoHhS7CK/h22F9afpcm5fSFs99AeglNXz3aWgxg4s=","f17-34_1":"/fXxy14LQYl56Ava0qhEEaNjZj+QGab+A0rOWRdA3BQ=","d17-35_1":"6c8NzYSavawcPgzZnA4ORdMsvYNX9unxwrejQGl308M=","f17-37_1":"a/sjGtu1RhJ1TmqvxRTsOxJ630qDdkbA1wiqqx5AArg=","f17-38_1":"5EggxF5TFms/iUASW70FiNCN96iuAIGsmumr6Mx0tBQ=","f17-39_1":"uwUW/z3nL+spp6cKJyzznwI1scg3MratqHr2Vb8zlNc=","d17-40_1":"62mTem+BCX1gzXJvfvFConcneSoO/xeJpuQycI42Q7M=","f17-42_1":"yIizAUfvKkmK4GcS8mZUmePtb6OdEJmepY2+rxwOQok=","f17-43_1":"vUV1hS64suw4PBmyb35GQ9wWWYdzuUVs+GVPcBTj7vA=","f17-44_1":"dkSGJUyaUhd4gT3YP1ZGxoPtDalYkAVW6jxB3SPNayA=","f17-46_1":"uHMcznbvpPC8zt0LDy8AY/Ehw5jsLtli299JBtzBkko=","f17-47_1":"Fv/K/domrDZ/bC9AcnjuXAOZvwdjsZG2fVI1p85PF/M=","f17-48_1":"AA5orjsx2VLRhU+IssDHE418XfuuZ0EYSH9+oNBBo8c=","d17-49_1":"ezT5h/C0cthgvSpP0wUKddnHSN5u1czWSCTr2fEWS4g=","f17-52_1":"0QN1FrK69NLpb16ABreQnuVmDyGTK2EX2ttbpop9S98=","f17-53_1":"SFaaw1Wj8cogVwVk08qzoVbKCY0Awq35vhWzBZ9gCJk="};
  const ids = Object.freeze(Object.keys(pins));
  const revision = 'round1';
  async function verify(items) {
    const invalid = () => Error('Use the original Paper 3 round file for this revision.');
    if (!Array.isArray(items) || items.length > ids.length) throw invalid();
    const json = JSON.stringify(items);
    if (new TextEncoder().encode(json).length > 180000) throw invalid();
    const copy = JSON.parse(json);
    const seen = new Set();
    await Promise.all(copy.map(async item => {
      const key = item?.key;
      if (typeof key !== 'string' || !Object.hasOwn(pins,key) || seen.has(key)) throw invalid();
      seen.add(key);
      const bytes = new TextEncoder().encode(JSON.stringify(item));
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if (btoa(String.fromCharCode(...digest)) !== pins[key]) throw invalid();
    }));
    return copy;
  }
  async function read(file) {
    if (!file || file.size > 240000) throw Error('Choose the Paper 3 JSON file.');
    const pack = JSON.parse(await file.text());
    if (pack?.revision !== revision || Object.keys(pack).length !== 2 ||
        pack.items?.length !== ids.length) throw Error('Choose the complete Paper 3 round file.');
    return verify(pack.items);
  }
  return Object.freeze({ids,revision,verify,read});
})();
;
'use strict';

// Only fingerprints of the public contribution go into the application.
// Validate the teacher's file AND every published subset against the same
// revision. Review notes never enter a flashcard or a network request.
window.PaperCardPack=(({commit,digests})=>{
  const fields=['id','topic','front','back'];
  const ids=Object.freeze(Object.keys(digests));
  const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
  const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const fail=()=>{throw Object.assign(Error('Use the original Paper 3 PR #1 file for this revision.'),{code:'invalid'});};
  function read(text,keys){
    if(typeof text!=='string'||text.length>2400000)fail();
    let file;
    try{file=JSON.parse(text.replace(/^\uFEFF/,''));}catch{fail();}
    if(!exact(file,keys)||file.commit!==commit)fail();
    return file;
  }
  async function verify(card){
    const bytes=new TextEncoder().encode(JSON.stringify(fields.map(k=>card[k])));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if(btoa(String.fromCharCode(...new Uint8Array(hash)))!==digests[card.id])fail();
  }
  async function validate(cards){
    if(!Array.isArray(cards)||cards.length>ids.length)fail();
    const seen=new Set(),copy=[];
    for(const c of cards){
      if(!exact(c,fields)||!fields.every(k=>typeof c[k]==='string'&&c[k].length>0&&c[k].length<=3000)
        ||!Object.hasOwn(digests,c.id)||seen.has(c.id))fail();
      seen.add(c.id);
      const {id,topic,front,back}=c;
      copy.push(Object.freeze({id,topic,front,back}));
    }
    if(copy.length&&!globalThis.crypto?.subtle)throw Error('Open the secure class website to verify cards.');
    await Promise.all(copy.map(verify));
    return copy;
  }
  async function load(text){
    const file=read(text,['commit','cards']);
    if(!Array.isArray(file.cards)||file.cards.length!==ids.length)fail();
    const cards=await validate(file.cards);
    cards.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    return {commit,cards};
  }
  function restore(text){
    const file=read(text,['format','commit','entries']);
    if(file.format!==1||!object(file.entries))fail();
    const results=new Map();
    for(const [id,row] of Object.entries(file.entries)){
      if(!Object.hasOwn(digests,id)||!exact(row,['decision','note'])||!['','accept','edit','skip'].includes(row.decision)
          ||typeof row.note!=='string'||row.note.length>900)fail();
      results.set(id,{decision:row.decision,note:row.note});
    }
    return results;
  }
  function exportReview(map){
    const text=JSON.stringify({format:1,commit,entries:Object.fromEntries(map)},null,2);
    // Only produce files readable by both review interfaces.
    restore(text);
    return text;
  }
  // Credit this collection in both interfaces, outside the card and review data.
  const author='Zhao Jiachen';
  return Object.freeze({author,ids,commit,load,validate,restore,exportReview});
})({"commit":"abf8e9ca58bef80c00f84fd4df0fce710627b566","digests":{"p3-13-01":"HSGTXivYB4GlgtoUXSAVp74QYGcFeF3hD0PstLa8M3w=","p3-13-02":"PlbPM+a90251jDvk8qizR5hzgH6TEju3CxjMyG/MT1w=","p3-13-03":"cdn6434jQQhfBirNZO98NxOsoWT5l/5s80mv1j39WT4=","p3-13-04":"U6xYqPsuLzbDRiCLy6GwLe3NwZHnKeShy9DLTsiv8iU=","p3-13-05":"8Y7Y6+1L0+BpA03gB2XIOHdwV+HNMr1tuWlVUrNP11Y=","p3-13-06":"NMtVqxey+rdyPPXYxjN7acazhq9L6qbURvBPeFRfA0M=","p3-13-07":"hW4NM4B+3VfbOWt6dVgUKuB70QfiJn4lZBBCV+KpCyA=","p3-13-08":"FGxVtt+ADtXgEmdWktpKM2YZu4HuAQe//O8ZSWsvsIY=","p3-13-09":"5b9QQ0e5Vhc0YCJIkB51xFF5WbWUsXiTHeupprH0R0A=","p3-13-10":"aOu/iNHZYTUHSU6auQgERKxD4jjbDq/CoIqAB3sLfgE=","p3-13-11":"6yHGcfo8WE5bBaybJ6nPnzEIUYhIHeuIRUTDxk504F4=","p3-13-12":"bpbFW/Cfs+OK602jBaEd/6sWWfyJgiQ9e8S+4Z4lXwc=","p3-13-13":"jEBvEeYdmb3xEwq4U1bo9Sv+P8PFhfGxlUiuA/+qJmo=","p3-13-14":"fAeMz87981ZtSEG9XqQdFK1w6NSfzy/LOhcOvQWjWms=","p3-13-15":"38fEQ/iPSY/J6PCGN5cSi8DQ4xpEh8WDHvrjCH+xMjI=","p3-13-16":"lAnsPh4J+vRtWZnEWdL0XV+65Zu13pCmxUi/ZA3TpJ0=","p3-13-17":"/qcuQCnyeIl/5KdwTixru8y0q5QZwTrCEFrpGWmlfwA=","p3-13-18":"Uqh9Yy59AvZAAk4wjzJOE+mRDgjwPAdcJUJXy37an+M=","p3-13-19":"2gu1PkGf0otitbZPsyRjRlbXTnio1oaw9YOhw6BmQhY=","p3-13-20":"7vR0q/nrErWnMlrMSe2DPOy1KgnLCl2SEAjYx5L38vs=","p3-13-21":"nFmr3z1htVzJlBJElqYckjvEgTYE6HkTO/HlwY/S8OM=","p3-13-22":"fEz9ddRcQo4i451lLVcM3wwSwuGObJTyNkGwWCTSmyA=","p3-13-23":"a5nh7ih8NBjAOqt1Pic1DE/4LUx+fyRsvVkRNP691hQ=","p3-13-24":"EkDhwZP4RjjMkpfnwj0rOQifaNF6ZMqWnvZnoA2mU74=","p3-13-25":"osFEWUlSeLn/ewKMIbm7V3TMAH/ZyszCfsm5ESP5a1g=","p3-13-26":"nNIUA+VBqPjeHA+M6v5CKbQbXx9IuvARgO7IQLRhiDQ=","p3-13-27":"8cb1dYXw2rhdnTDRZojKjxlfmV1RxxGnDezSpdnLSkw=","p3-13-28":"tczjXLAulpXkNqKM1AZzzigc/jfWEKCvK4/wsiadgH4=","p3-13-29":"ZL6CEke077Le6ho5hddcvJHeuQDklPqbxWDwZlHlyuM=","p3-13-30":"IoTF2h16H2GPTek/vVOOU1VpO9FSxu2OSMFlIDr/dJI=","p3-13-31":"5OmGEuZDnECJYeCL6IacYTcaN1esJw13ziC63RadDR0=","p3-13-32":"8FqUJhnkW3wy/lQLR5W0nCoUWVBbD4cP94DW6PlL+XU=","p3-13-33":"7i9DcsHgCwpMIr296fBZmBIOfGSqyq6jknjyR+FHI5k=","p3-13-34":"npRLa0l5RVzOEzpErphVa9UQ9RuY3YUkxYMIkF/CbLQ=","p3-13-35":"0tSHET46QByCSkBSJ1C74ympp3E1lvIu17d41cxOxm4=","p3-13-36":"Aqf7UJInbbXn0TXer8OFeJZQkBDvff0QiyEZLwvTk8o=","p3-13-37":"BrP8eEjyvO+NtW0TlXEazZyzOoYnd/9rPLvkpnBLm68=","p3-13-38":"A9Qsiat6YWj0ZJyygZR/tmoxENnXhYpOQsaCRahTd/c=","p3-13-39":"Br6csUvgAGsUhqJZrxMN2IH/j2yog6JLxPE0PVZ/SMs=","p3-13-40":"rqT62A+rYCa71sHo75hdHU+y922xHBLp0yMxweNvrfk=","p3-13-41":"V3CR6hAUY/TM3E3yfiKDFyE8YSzDP2oAV0LHAteG/wo=","p3-13-42":"zFI3gpRnJ37Rebju0GLpylNXRyq3w3rQnN+D51H6mq4=","p3-13-43":"Fi5le3GZFzh7N4uimDJSrh2vrpWVkBwndjAl2G31/nk=","p3-13-44":"X5VyuYPH/MnVt7GIZpfwz6hPBN7ieK/3fm1fDZU6qpQ=","p3-13-45":"XCqlyCoItVljeYUIhEbpl6nnHmWJlGh98RDCmH2TMFs=","p3-13-46":"bcbhG/cR+5ehHvZiXgRP+XFivt7BffJ4tib4PAZH9fg=","p3-13-47":"YtpDFYPYSXpXPYuPY93SqjsgHCF+o2UfqU/URWYpD0o=","p3-13-48":"8gSodx+fw6CH9uI+0dX0ME/flG8iCrR6e3Usn4ZNvmg=","p3-13-49":"a39AirVNAbHR0puAzMY1nLaBRvhBaK4oIA2kMHwH0es=","p3-13-50":"jUBJXWx/EQZY1lnEde3b3MznFJ5+ndZgtR1QVIUjHaI=","p3-13-51":"5pfd91xzdcutEkY3KCptUh0+TRPSMal+GTe+70oY5jc=","p3-13-52":"Ob2+oItgXMpMhDh9zOlQN2x0OeHdvzKGpmw4QTI/pqI=","p3-13-53":"Opa6ocZzfTuHw3XUC3LTgplQdYpzZoKcVul8AK6Ykxk=","p3-13-54":"7Pwl5kt/93sYNwOXDqNn6gRVD7v1XVsSPfYLKyYqeyE=","p3-13-55":"rGAbKe1oKMVL2BzK+3NbMrWbAvbqU0h2Q/Vl3UfY490=","p3-13-56":"0KI6MnW3An4vtArdjhPBs9Gk+vRW7aGcttT+8rj+1fw=","p3-13-57":"7Ry7kdNbpZO7KlwTP0i8Ckt83coaRVS9vAtOYnT6VpU=","p3-13-58":"qtdLY9i+5jp4H8+d7gbEgo4PaGtWtwg31DRgGgwU+Ss=","p3-13-59":"RvilenqfQNaoI8/nVOHgYzQX60hzuAS9cfv2hqIFUq8=","p3-13-60":"1cb5QsMSLi5RzocqSQ02li6IKVKYdVU+GTLI3fEOeeo=","p3-13-61":"E9yBhPzqL+POX+TY7NZaRaYXCIDt3P10aaBDv0wZV7Q=","p3-13-62":"PHI91bAC3UxOQWDRI0zdgSnlfy0ECMl89nTnCqRTxXg=","p3-13-63":"wWtxaG/UR2ulVevL0g6X8XcVSp+HN1bnh1brciSbn/I=","p3-13-64":"SiyU4EQDrEazioejkBi8Jf/NhgQXt4c2VwPU9diXVUo=","p3-13-65":"1hBN9PkaxqVUbw89FLxRI9K1JTSBCVMmQpvQUBdaKMc=","p3-13-66":"CuPR/c9zFh4Vt/2s1gv4qV97TE9sVuc3t8J++bONX3A=","p3-13-67":"JAv6YxXS31yZEF2pxykgvC4tPKFn0HHpUAWImZPZotE=","p3-13-68":"SsqOPr11uJkxwtQp43x/6hx4TE9mu20JqFfgsxixgEU=","p3-13-69":"XZuo2jNzm5F21rtLlylD5ExoPUQdbkRnRrQ+1lBQ3yA=","p3-13-70":"bGZo1iIXQqdNG+skPCOp2TWcxe8uOEDMALcQ/KJzzMA=","p3-13-71":"1UqmPHO692jiGteDDKp9scosVhyuPsdx1gvJVEwG2zA=","p3-13-72":"nDjKQ79mPuc6OF/VinN3uAcbbsvBRE8J3AWTC+PhWQk=","p3-13-73":"CmMr2XxW1Z6oVC/k/25lGiP2YX62z9xBNYKf8D6m1lQ=","p3-13-74":"AfZaPtndT9zI5jJoPfENfLSoc8Cj8iBqjrdcfW4bb/I=","p3-13-75":"iu8gLYZsK0G3m0dndLPt/cppVICqg/P9stKecha0iJk=","p3-13-76":"pw2ARIzBlz89RfEek7wU/LdqOTo/Yeqtx0muYC7qaOk=","p3-13-77":"a1ej7Vh9Hs/HIqgVs4HAYviSjQn7Y4CBo3CzB1XBg/0=","p3-13-78":"q9seKc1vd5ZK8rdAG/rdfWOviD8nY6cbYOe0s+SNXfs=","p3-13-79":"4ucdpHlhEYMX9rLFKMPHJIOOiWNqtOremIdL6MUmfaA=","p3-13-80":"Unzg6WaHBRgyI/V1AoQp4vsNdHAgae2dBA/C/KQROMU=","p3-13-81":"BZsVFxw6dclYPVCP80aJdzqpoxM+y5SA87IqbOvfM5U=","p3-13-82":"pj3zIkz+LOvzMbd0ty/BaAw+rfyv56IVXT2arx/VHOA=","p3-13-83":"u+zTMZQ5qf6qCsL/Ma60a7r6K8W9zvwiO08P/4Y0p0M=","p3-13-84":"+OMkgmZC3zNdymk3IuJGpVjm8htActN56Nfnm4T5Z3Q=","p3-13-85":"ohrAkgUoi9ZektmHz0mSy0DBnx36cnXNKDfaQEXJuFM=","p3-13-86":"uY9YN1j2EOq33ljwMY+Dj73jMZaVJqr+LDnk+7M15No=","p3-13-87":"eMaO794b6saCCU1glnwPqQ9clOa0G23vAH0lvvxbe4k=","p3-13-88":"WmgTR4MQlmZzbKYRELMj7l+2NjJxjBYmB1/S6ucbZ4Y=","p3-13-89":"q15VGjPppINybdFqzmG/7ntX9k7nX6pr4jxYP/RoF4Y=","p3-13-90":"gtdAna5BmsDmAEPcXH57NpAqaPSCm19FDz5XUbQgRQw=","p3-13-91":"/WCA35TCKssovYOLWmBc52DBE8lq24GutFDC0FSSHMs=","p3-13-92":"6E2pD+GWHKqBA7CralJnfFH7FoWk6okKH6s7AvMViYw=","p3-13-93":"aPTNp5IeqsyuNQaQ3NI8NQvRnvttOd5A4icORNP9lMM=","p3-13-94":"79l+hFm6guyquc1oridZrijnYksFPlNscg/AqVhwK00=","p3-13-95":"ua9ZnNd91ruqBCz2DrbRyWo3aFu0b8x/0waIpFXRSTI=","p3-13-96":"8PRMMintOspxW8Sg3Hs2FhSEM/n5MAfnXEKtSXtX2jI=","p3-13-97":"+lL6shYxmngTI4z4NgdQgomZk1uNSqjPDCm4GY5SeoA=","p3-13-98":"e+eyh0cCgeuw7AK1zV7WTZJ7zF6qGxwP41iKwpfKheo=","p3-14-01":"j9wwRvdkkkxApRLeL4jp+ow0yIHrqRkK6K3ygeqwEMs=","p3-14-02":"5df8cQI6HB2UBqdmqJe4SqwtLGPnQz1hoOgpUaxVH8E=","p3-14-03":"7tTCq7CFqTo5NLcA54D4Tu7LrqANHHr7uhPrNlmXQTg=","p3-14-04":"gKqj0T8eznOY4MwEmHCVDFeqJmATCh/VYjQdb2tSBfM=","p3-14-05":"fBYwtrSJIxkhpdY+YXPurhSLdE660qAqUs09LccjX8A=","p3-14-06":"/gr2Nsi9vBX8UJ9mzdXlKPrI9HJv2TJwUBbdBl1yoGM=","p3-14-07":"NKmVo3oS2P6n920o54v/3/dwMTtnVUi1HtQ0kJHtQaM=","p3-14-08":"Utn69O9LSBxAxMIuld2h0FIp+dB61yWAMs2CgTSg/6U=","p3-14-09":"aQPZQ0eExpZDDpGlOP722AF0Dq+h80o668ILv5UDcHg=","p3-14-10":"2ZbnT5Nu1aXF5z2lw60pOfeoooe8SwztNCCPTcr/9Co=","p3-14-11":"g27p6tGDnRRvSIuFiQcdomfpQg/pkwiFpaDiJY9jLV4=","p3-14-12":"O/N1gx4lAqfKO0EdkmvJU05Fc4FFTNMpryRHACC1n9M=","p3-14-13":"+8WhtMnONa4IYOXteEOqi52zXKFvHIuwSbFbxKdBDpY=","p3-14-14":"XyWD2mWvWnbLoEHuzvKQmmlQ09Ae0VNv7fRPCguQD/w=","p3-14-15":"d1PfA97OEY9NEwoNg69b9lT+Oojx5dLeM6lrNz0s7yg=","p3-14-16":"MfA81OsJj6Cf9Pzxs4+W/kWNg0RJv6eIwOZnX/mrVjM=","p3-14-17":"xc05uQVlCB3HWSMGdNNvfB2Wkq+41LPes7+qf9hzEpE=","p3-14-18":"J6u1+1VCSqZKj1TPfWTY7ajkNrK+R9BGfrQ00vkAeaI=","p3-14-19":"tDfe+BYFTiNBVRNv3f1DDhiY1h6xZM8rKdlhxC+kUyQ=","p3-14-20":"S24RLWV6sowy0D5VZzYhsPPQZxY7S+RikOUowM7ZFHo=","p3-14-21":"09ptvGtdA63FmFTGgGM2UNlRBPZ43Puw0KQq1E32BZE=","p3-14-22":"G/wPrrmyvRQwJq35ZLhFJ/SqrhFDBTlGBR2l4B5iW0w=","p3-14-23":"5Oa/haGsToGL3l0YiNZBTv0wYpRfuvWZ5D/0S9aqw3s=","p3-14-24":"BiTv/6Ev4t/y8ktfnh8nErd3hSYEmbk1ktFgLUDDGk4=","p3-14-25":"SoKd1CirS2nbcKtEt/WwZp9j5ahOntTQUO9AOVFqem0=","p3-14-26":"k5r8nSZDSAKx9UrNuIKyEw7iQBecR9q80LtCT2DEIm4=","p3-14-27":"AQ0vxJ9uS6lb5d4WvJoag7Cu2Axzlq4/dMW1woCunVs=","p3-14-28":"Tdzu/RUo5U1tfUDCYwuUxmIuV57Nz1kv2YCqKYNxr0Q=","p3-14-29":"H1NCWJ58DkT6/yhVaj91eMx4Pd4BNDapR5dPLlgJsMw=","p3-14-30":"EQWSFsk2kvh/rwWWEwEwxroumqveATtO6RXcBQf19NI=","p3-14-31":"ZmWwLhZKYKTc+I6YJkf33GbnvYtUKyxbMVLas2kRRSQ=","p3-14-32":"mApMGcrY6GH6/5t3mWdFWzYhbcfzxlSdiLYmGtWxaw4=","p3-14-33":"mW5pmDahGGefhtfuDhS3NmRqCmo3PESgVxY1wpAUaKo=","p3-14-34":"wbF7invk7BNLHS7fKFzNACpwSFBzpxvTXAKWK1UIHAk=","p3-14-35":"+bz6xWs7F0bM+MQjUA4NL09fPiI1wEfmelUxANg2s6A=","p3-14-36":"S8RdEhI13YUpHNdJbFoaCTsH3ADBTUxm/2lujSCUbdU=","p3-14-37":"gVzZivIs/kHFLYM0QfMMDzxUGBAX9145OjXOfcVOqDE=","p3-14-38":"qQzwFWh3sNTxTfK45XkptZE91+oQG4a8LjddwXXtc9I=","p3-14-39":"ykHFgxaZ6RThBGjGHlVKQFYBGtYQYVJBQrZU/80UvvI=","p3-14-40":"YXrOYIDHkWjsoYjZFcUob3Jh03tidzyfHoObQ39kaqA=","p3-14-41":"1ldEVFkBjgD39ex974wvJVNmAytwVONcWm0i/4lswm0=","p3-14-42":"ftxR1msyNObENWSBUM80j/weqiaTKl5lT8IC7E0n01M=","p3-14-43":"dmk44vmNOqV3nzSiybtSCkBnkL29LJpHqFfmv8z02Wk=","p3-14-44":"Og/fn3kpa1iB8FIl8v0EXctZaQj0lPcp0RvuykS4HcI=","p3-14-45":"PbjiTLnH5jt9TUV+EsHv+zgdZ+E+sqzrpK/L4b5wpUo=","p3-14-46":"QX4ALVJJiIcmY/IpysrxC9jERX0ZnQ1Ph6vjaIXvahc=","p3-14-47":"AQy6FoOAOXOTN5AsqGoQi/26YLXt++6pC/K6Qc9otAM=","p3-14-48":"VwZ6hadUI+djqPSWSWP8OpxMOs4377Sv+R3wqnLOeGg=","p3-14-49":"SfONRfJTauUuXbXgSKTh9ikokfRn9TufWoNNe0mrxZ8=","p3-14-50":"p/l5arhVsHU9OdIURYKpTAbeOwoIJHJxba09WBwodjY=","p3-14-51":"luhaUUETwUfwCGQVaMQsMfnm1dNDXwVSA5rZyfCy/Uw=","p3-14-52":"KJ4gRDf5AzG0qI5fvRFaPdDgwj5MiIxHGvpUDIPF4TE=","p3-14-53":"HZQRd2x7tVlaK0Mr4z9Mfd5LgmdYXIwDZi4zGazUTwo=","p3-14-54":"+B+mWOm6d138rO5dqcAg9baWhaJMHCKxHE6F7rN3Dwk=","p3-14-55":"4dB+YCd65E5TKLR/rMZki3mYJVD/5TpPO/OTC/VluHQ=","p3-14-56":"KAEHFgDMyWKcMNIMltp+W7sTNkONHa/h6JvVeO4iWTY=","p3-14-57":"CPhXih0OMAR/1WiPr7BINCjdw+VbPWZ1XZkJlnpQWhc=","p3-14-58":"3IPV+aYdW4GuLZaTioQJsvVsKcYWA9ESK/kpkUittZ0=","p3-14-59":"1FkGBx1VToFkiGqHpVDAL1W/7u+J5sA09j8LnNYd67k=","p3-14-60":"vboWGbrdMJ2U+4FyEvrA6uNZIePkcQJLCdL3MEAOMFk=","p3-14-61":"U7RMM8KVLWrDlt8BhlfTuoVXsjLsm/d/Z+64MSMyenY=","p3-15-01":"AAX1kqhtiSMxMSq4dE53YDCmYXk9+rSRNb1aclaPOlE=","p3-15-02":"Lww/E6IDUgQdxPITKCB/8BxNZjXRfaBzbAWqvDTHgEk=","p3-15-03":"MB95qwx4lhmJ4OhTMh3105tthUffRiJWLgN25K/6Ka8=","p3-15-04":"YvmbKGUSkL0Zz65AFym1qQxSS+4u8felIvt+Ob5usuk=","p3-15-05":"20trufkJhgmxFdM9Dk69ox+LeVgNHQiXKST6kRHqgUE=","p3-15-06":"sN4CbzxpXGGYoElDRGCf4WsUHR+gP0TeLX1RHhgeK7A=","p3-15-07":"vjE87taFvgh4TUCSaBlYvUrHYspo/l1Ah0CGzR0V0uo=","p3-15-08":"KJCDQH4PyQCxzFeSlODlBjypJhJ20AKKTJuuRAILt+w=","p3-15-09":"Q5pgk7pDS5f6BoAnOhjmU5D26JfcnRz4F9sXwWciGfE=","p3-15-10":"NeOwprJXCjSTb0SNxhJs2MpoZ/2i89+ecvf8Hy1iivY=","p3-15-11":"OaPhCksjl6TxzrJeLoCnjYMqXYKaBpZOmiFSVElyQz4=","p3-15-12":"Nm0fW3axFF3OJdWkT5FtF49Y11nUtjSqbIEFbStRoRs=","p3-15-13":"FlIILG9VrJVGJRxxod31viWlzJMfxRv2fTuNwS+OfK8=","p3-15-14":"9HIRWQOwlvR42cNq/Mf77n9fjctAj31EHDBdswI5E2s=","p3-15-15":"ZWOWhW9gTl6WsY0Lq4XdhUT1kIKe70hmeuvvCekkgfY=","p3-15-16":"TYG3gmQ2YdGeoSR1FlW1gd1vVdfqSUkajx25E2Ct2/w=","p3-15-17":"slLOt7Z0TJ6iuAC4s4+4Nt0eBq1DjSGTYiG8krZgOpI=","p3-15-18":"d6PWRJRE7jQoiiiNq9Ahiu6p28crUJg8Jv9Xo/2y0Qk=","p3-15-19":"7fKUc/dGmHBM9olTsK5smRlGnxXmL5VEXZt79WuV5kQ=","p3-15-20":"hRFZD1GQgCfIDsqiPpkFOlXmytbiHQttWddnec2LNt4=","p3-15-21":"seDO8xtKtaZzJ1Rwk1gzesevJeLqJ1YrUCrfXlkMza8=","p3-15-22":"jTKujEStTY6GtehroASJK1+sC7gmKSsblqWs4oXUsNY=","p3-15-23":"jEuIOExuSIm5ZY2mCyUa/dQF6J1vIqUUw8ZDNq965fc=","p3-15-24":"Jpw0yo6VRd351L+w3oxrOwPGxEHrexFIoaoepbTMPlA=","p3-15-25":"eBKu8Wwy63iOs1Rpv6m7uChnAyTJytu5aa4w9ed0LIA=","p3-15-26":"VXj4peYJuiryvHJ4LSI5WkMqdtDt1Y0A1z/dfPgk4y0=","p3-15-27":"F82kZsBfFPDPmsavMWRNhdV43Q0NIVullH3mYPUyH9M=","p3-15-28":"AuwNoSkICRyX8L0zEm970RA2LhuqH7zABLrEhYm9aQI=","p3-15-29":"qDLXx2XusS4SwYokr3KodApSb/zaDtC/fpEzvGyIqTc=","p3-15-30":"qdsYiyO3fy9xKWJ7pz5m4jqyHKuIFY1KQIxMRGcv7H4=","p3-15-31":"QcI1is80bc2djNpgclzwp2g83FCHdZqm2Dzpmk7Ung4=","p3-15-32":"hTPdbLzniEq2519X5cKk8vfvEfUuxRKjrdzyjyWI8+g=","p3-15-33":"In0aVZ48FWeDfWqMVDqz4N2ZDgLG9vwuP5STtYpCDds=","p3-15-34":"lvASmSLesx+KsgkxqLB71WfcO0VJ3Oy1ZSifannZY58=","p3-15-35":"xRiWjNib3ClahM2MbdBxPLvjTvdAe8ihZfNBCwITJlo=","p3-15-36":"OMOWRccriVdcaKH5IVZj8SSS7yJgQBOKmSfaJ2oY14c=","p3-15-37":"dzRk7zSAGs1BH2sWFm08a9UNMtEuzM68/pOJQn2X/r4=","p3-15-38":"3WnhwJpBnjj+iv6F2MgVg7EBujYbMnCRTZdYv/9Oifo=","p3-15-39":"WlJjH0eFSaZ3ITIlZ+o5hJPTMwj6JjpdEqokLVhmAwY=","p3-15-40":"RCPUZb6FEg8spvGCbQs0KiEc/pk2Lz/6UDce/I3l5RM=","p3-15-41":"kctr+zClpk0UDbZcar14OHiroBmw7oKdRqFLM6jaFG8=","p3-15-42":"HvS4R/iopYEhtFz/ndia4BnErqJlgH3r9V5Ap7x5aXM=","p3-15-43":"/Bn1qh5McLbR8oSBJjifoVNcUgk138/QJBFPUojjSJI=","p3-15-44":"oImiVVXkzwIy9PCew3hZKadDvXcDNNefEqzkKZx64Fw=","p3-15-45":"H8oV6GkjVYQRzplwzwKd8dXx+Oza8pA463/VdpdQy70=","p3-15-46":"bgiZlgxf2HbQ6CcmhJIuszRpbRfHAtX1yQrys4f+Wi0=","p3-15-47":"BthWI3Nsp4eeH47BF732NinHPZX6BQnXbCm1RjCA/lg=","p3-15-48":"JOwCR4JQRtDdU0YGXmAvGQ7qjntftA/qr1XYJgyCcy8=","p3-15-49":"cWi/iRajhoBHQwfCLHB8ucCg9nkV2+0+m5GoD/eb+ZI=","p3-15-50":"s5eE6Q1gLzB1IHgtsFu7tihQIl3ymfu43fqmvDhZxL4=","p3-15-51":"hW8TNOo9megwqwuQTGgZfUKqtnN4IqWSZVTTPSxC07E=","p3-15-52":"IlNuXausPfma/ijn64qqpiK1cMNfQI21OBdGBuh/pvY=","p3-15-53":"a0wC9QFN/x9Vo5z5woDEUaBqc0HXZefE/dIiiNuEStY=","p3-15-54":"CJC2wHbYJL0mS3NVeq46lj1D5gFxr0Z6IPHNB2he2h4=","p3-15-55":"8JxgPxRC9D5VwCzIv+bhR/OtJ197eFgYoPAm2okVGkc=","p3-15-56":"lw93ommAWmPOHwuifegBSZK5yEveO821rZGGfUhU6mg=","p3-15-57":"mfp/wsCBonyGp5EEOFQNIUdLKI4JPc71fJoNt2cTsuk=","p3-15-58":"fpIcGoqp86STmev53HmSTyPyTwUH7M/Mr6DXftRZL+Y=","p3-15-59":"6NwxwnP5Bd2dWvWyHNGdZhiWjQY2aqT6MMCbFH4BCsA=","p3-15-60":"T73ugQuaezpRdJbbtK9JophSLs3/vHDQkO8AxKfIw6w=","p3-15-61":"HiXQCa9YTmUcNZiEK/DXNRlufxYyynunc+bFaebgOZA=","p3-15-62":"rwkisa6073IAIYBW2BNS8i0AWEO7EgqisZ7AmvJLwZk=","p3-15-63":"QOlcb6FETUsNSYtgAt1zO0GnMygDWq0XQ/NDYMR5KAA=","p3-15-64":"8DBlYDrH6RQkIo7iW/TnSlZOtAbL2VStwMJcq7HZxf0=","p3-15-65":"/hbPcSXuqF/lj0qCIhcCBqVFMRxENJe7xDUoWksglro=","p3-15-66":"rcSnsyfCDy8KSBMFLlr+3+hMUfbT3JdEm6fiR4IlWFQ=","p3-15-67":"RNYT7Ecs9DXfJYO6Z04YudDojuOEUQLRp3xLTzNTW1E=","p3-15-68":"QI26jdOOM4kWGwqu4f6KA8Tuck/rNxNvgGdclrjqNvo=","p3-15-69":"1z7Pe05H1uUmgnEaN0g4aueEiSgo+NUV8tf+fLPUBBc=","p3-15-70":"YGwwQyJHK8e50p/EGkLD5N4ivmgml2EpHmvsaYvoO88=","p3-15-71":"woB5fCUDnzfLRSjcpKbsqaPSlBtlPN0rzbfpIbChmJ8=","p3-15-72":"UZshVvUX0J0g1KpW4+EsRXNGjQxD4kMI6+4g8CnisAs=","p3-15-73":"R1hino48vuHCifi/kF45+xsBj9o4DJyfnqFpFKR6WMQ=","p3-15-74":"409wN+71QkOBtVZ6VpGJNuksb5Ebkz7+phUirGOPGoE=","p3-15-75":"eRHOTc54ROzcxuA67sFhxSqGiwe7DeuimfzomIcsLh8=","p3-15-76":"xFQyU+r1s/Y9yogRaQzubU5G+6hggULfcjkrGm8zQdk=","p3-15-77":"SMY/R15+sbKhUlQuQNeHZjjGSnqI5MHaFZhip2GfNV4=","p3-15-78":"SIZ1lH2rBsaQdcKf1SAcc5aEE2cTUHiDE1/X4HVqOqE=","p3-15-79":"rMu+cEWW6N0taAhyfGYM5/Mr9PKf0QBVd7onKHa6o2U=","p3-15-80":"97DF2zurLndvE6dYEyKhyrC/S6ot6MRDZFngTud+V9o=","p3-16-01":"yevVO/Fgr2OZwyqE4TPr6U5WRKeGdY3cJlJW+Bey5Zg=","p3-16-02":"oVTkqHB/uqXLWI8BVlMdHORxAudTA8hSFZBNPNch3fc=","p3-16-03":"8pycP/mltiARKi0Oha2Vzr+uScy8AcbShx0u9osxkeo=","p3-16-04":"bU3y20SatbeO5dXQWvRGIvXin3Q8fHP5xpT7lrkh+Q8=","p3-16-05":"MSEgpaU8WU5/eYK8OO6CY9oBguVmAedJpd1IiOfF9aA=","p3-16-06":"Z9HwSIPCXirQog9tcPBIdjPcdYA1B3lwfyKt5PEbB0Y=","p3-16-07":"UClBlheWHFRRQQd88RzF8ap678j56s3LDaf0TCZb3D0=","p3-16-08":"ngkJsgZAiX6FSLBq9HIRs91AuiQgox+aqjdnNyYc10E=","p3-16-09":"KEc6GsPJAhWIoRRv2S+qEGNMYe7t853MySBeWYM2j0E=","p3-16-10":"q076V6DXrfqu4AefIhfdDhQB2qZ9zu4UBXPS3yYKKVY=","p3-16-11":"x5ZP/rl4Vr/dbbXTHkXoqu92GqN7tdfdZynNTAxv9Mg=","p3-16-12":"/3uUci4RyUtsjE56Wbtrdclmp/nu2z66xrj2vXQtmok=","p3-16-13":"CYSgRrIlLZfFwKnCttDu/i1NlRU1reDRwuSaDjty+6g=","p3-16-14":"I/FACkCkNdWIeAUXlhVTuw5RaTIKOZQRO3SnD3hIQZ8=","p3-16-15":"jjt7+YcNHAwun27LwrFMaroyM9EWmiHmgq4E9RTFCo4=","p3-16-16":"nz7jg7guAFafApmEbqtRvZrczK7FZFNgGMtOdpbAE60=","p3-16-17":"iSz0N+OhN0kOyEzsUo5w3x8HvlzUPIw58tRbAKXEQ7w=","p3-16-18":"ZGfoxYxvoEDRPZZK0V1m5SPDbKgK1y/Eg+Le5O/kTkQ=","p3-16-19":"UydYrWnF0JX8Xrs05LEJ/DMNRUT3Bjk5mKtd5PUUFZk=","p3-16-20":"DxmHGaRUS1zubm1oMQ87EJe8saIV/g/W0uau1oTpl9Y=","p3-16-21":"ghnYQwyHolwJ+1T421L4+ssWH+3LC+ZAer9PDTwy8DI=","p3-16-22":"vcbx5gsoBP6vZfdlurn362U0zqzbWiL061s/OXdTrXk=","p3-16-23":"bW+3bYrjy7ArxqnfbqVPC+Ts/qFtg+ykn4rkemGYgMk=","p3-16-24":"lrvctmdF+wTvc6Vs+c3Xcuzw8oKzF304Aj+AMsNoO5c=","p3-16-25":"7mBla6zwsHgVBxPCceaPPKXzuvzVp/AR32WVAx6vSmg=","p3-16-26":"TrpF6rbCdVKfgrRV3QxuU11+Gg27QBcq/n/8Adr24Ss=","p3-16-27":"0p6S2hMwsb9KYJANjmiK/139DJMjmZoENLQGWzCQkLA=","p3-16-28":"WWpRTCLZ66sFW2cxHfXLPnFXePyLacPuCQ4R74WFByc=","p3-16-29":"5AxUaWvMiD2clZgWQr7NjC0vuqyqOZKqAgJK/gRKjAE=","p3-16-30":"vU8k4vtbN6RT/elvismzt6sYKT+aWyXUSHDI92ecAEA=","p3-16-31":"NApCLlfh/A7TINQh1Qrh6XOlpYs+IpIauBhhFCoicR8=","p3-16-32":"8aXmbZO4t61xFIXyN5Wohkx/qg52XAYh6ZQ0JZumCHQ=","p3-16-33":"XBiCbIbYFqaGtd/g845tFvDSpObOrOck/i7bJVCXnYE=","p3-16-34":"PqztN+yYBM/3BPFDYVwGiB7+wlGOXYbt/MDjK3tQToY=","p3-16-35":"DleWv2lFPHGPCQcTP4orN/2vgU3Sgzl4pCzo+nyaIrY=","p3-16-36":"lQbQK6ymVzji0Vn2v8McU9MJ1oVhOGCZKYC91rburzQ=","p3-16-37":"kXNsnkbqXxwRGiV47jZejmOylCYsSaqRCFGH9Qg5620=","p3-16-38":"qmDheb8AAjN5lEJR3ZeAUC9encxO7G1WqgH2iI9s5yc=","p3-16-39":"FWl1PCrrg9HE9zzd98JAJ8fd15Nu3QMwyfRgqF9yqYo=","p3-16-40":"RBNCf1/Nx2qsavw53wiRGqOcPGUmro8VDJ3BU9ZfwDY=","p3-16-41":"uJpesybt35h/bm3tmoyZxSuuaQkjgklsNuxluOSR6JE=","p3-16-42":"ywJXHkSISlzIWwRdmZAHxy18bXXj1aPbf+TCpgYmO4E=","p3-16-43":"DgjFnAU7xoIQglCKsvx9ERu5IOeAbfZTftd/cVqtzdg=","p3-16-44":"gFOJhhOwQPCyN0FZavERwNDstKfphS4ldlI3e+ZsPBo=","p3-16-45":"MPFs8PKhh9ygv06i/3g6oPJ/tQ66MhNb85CC97e0v18=","p3-16-46":"VEZSAKUhS7hY/U7mlpJZQ+Tk8cSen1xtHf4EhJFo7LE=","p3-16-47":"kWHOyv9Hct81/3XWlUS7WAMcbY4ns9KMLgvxQoyB1DA=","p3-16-48":"37OUvLfFxHNhnRIK3MPodjIppIDWwxcmtiaB1lH0m4E=","p3-16-49":"JQn5PU1n34F8jkD4Xsk/rfeQf6L8Z26IRW8yhid70S0=","p3-16-50":"HBlaMSWX6DpipMbnSOya9lzrRgYXLd7X1UpWPYM+llA=","p3-16-51":"UjmUQKvsbN0Fp2OF+aneyJjIyv4XYo3VDUdgKX0i21M=","p3-16-52":"jkyyieJhxHArx5K4AMdJzOwhwUs6m/zllXe9+9X63h8=","p3-16-53":"YMj9uJGHeDruweSzn8dYB8RPP3+3gAzkDmd5TR8NVjQ=","p3-16-54":"l6b1ohjqeqR4gl8hwMITflYYYpeG5cnoFZlV7pGUCaU=","p3-16-55":"Ugejg2NagH9w7VYPnZY+JrMCri8IFNebum8Bzc0rt2w=","p3-16-56":"q6GSBhxxinAEjdWjGblfPMdTTEQCgUrZQIPv9/5AL70=","p3-16-57":"9ch7P7oG3MOjqPKtrn1Inxd/SERbQBog7/2q/joKNBw=","p3-16-58":"y3Kx+NhnNKmDZeGCgrHQEpfU7NukgXlhjnTtS5/zrhc=","p3-16-59":"5xxWpKsOe3N6rqZkHza8QR1fLf3jR7JoUce6sTTCpRE=","p3-16-60":"4MT/tt33jq/XA0bffgIIgd14sqnLCFKqoJY/O8bqlJo=","p3-16-61":"tsYMXVCCQK1Ia5B7QdeJvT5Ue1v4V7fDUYDGrdA3P5w=","p3-16-62":"b9MZW3y3c0mKeSrW/frh/ruj6qi61lkSLn4rNYBUbYY=","p3-16-63":"fXIBQqvyaPoP7XW0oigvkyzJ6yB4C4C/+T8kX3itE1c=","p3-16-64":"CWQaYIVHny0PeFlEmsBcIUuTcb8pDyi3YCaKgSKgTgA=","p3-16-65":"v7v50TTWjKYAVD46j5jLFc2wSmO2Fpp+lPBBpkR3KUU=","p3-16-66":"AsQlRc15+DHsH/4OKeMjD0PMUbmdmpeH/ichOCTww0k=","p3-16-67":"CsajQ1GGVUOO+4ZrOmngAOlaXYU1uGynE6NfeayLn2E=","p3-16-68":"THXo9ubj//B2hJAi/4Zu20BfF5bbu/Fr990BFym21fI=","p3-16-69":"f1G+r3I5x/YN/TDb9sggjVGmBfI+aIzXpWv8lzBGZEM=","p3-16-70":"otMsjCaThbN9c1R2yaqBN8dALaithR+sUqKnmtlKrRs=","p3-16-71":"C/8fDiu0NuRBasLoJoM0Q602LgKw01/N4AODY/Rs6og=","p3-16-72":"MBkgJ759d+jRF4UUN0JoCIkJtvXY6ivHbgO+NpPGJDE=","p3-16-73":"q0bxdzvTrHdFa5g5QcGaiusvSgcvD+5YzL1ITmhBH+k=","p3-16-74":"au/Z3sQ5DIbvSjflFdBAdCH8Y2pXIbDAh7OgqyecYeo=","p3-16-75":"HHijGqb56uhKVkTnnZzTzqGd0TCZaXpm8E7iQYTpms8=","p3-16-76":"/eYXyQxFxjB3S6Vat+dkLU8lqkGLF9589CfAO4ClmmI=","p3-16-77":"uuYrQTnGMLNBqgVqc6xBC6DgqL+piTXJidCGcyybLaI=","p3-16-78":"D0mxqgmHBQAbqDu5AfPuP9BheGjEnVOpDdDW3PChl1g=","p3-16-79":"qbYPdNe5IvWIlyFTIZWR7SCrS5tgiloDtUfYKpdKpYU=","p3-16-80":"v0t/oEz9Z9od9bdRXrGJ13bsit4I+nz4Iw+sDYOvALU=","p3-16-81":"lWSghUWhTKGxyzp2vKeg9xM56Ygn3+V9R9HFWL6KO+8=","p3-16-82":"7gdtSv8JyGO/ES5zi5z0BdHUorYSVljzHPxUJHODwxU=","p3-16-83":"jJ9LqHMpGWvz8cqpoYdYHNweQ0hdJ0eZNeuoQAW4By4=","p3-16-84":"liluLZKIKIGQHwGkm2lDeJVB2uf/S8BgELHFUW7ePTw=","p3-17-01":"wIm4BdQ8atLDwEtZo4VPMGfdFLUNyKyZZz+tF54GBCo=","p3-17-02":"fnM1l7FMlhbwKhA4R9MSTBj0VYrHTxEDMDZsOLtZmlk=","p3-17-03":"iO9VQJR/0A0oLOteX+6XgUlFHZ5UzcBt+QHUU+oBY1s=","p3-17-04":"bWQyHumgJgb/PndXDBHpH/wD8qmwcpyvZd2IIaESTrQ=","p3-17-05":"D0wn9lqxNhJHRpu6hzKI7lXscC65rjViDvy6UPIxTsE=","p3-17-06":"JutPYbK3ugXOVbI1lKSauFnnqDk28gJt9autvvYeSC8=","p3-17-07":"OTGjnDCDulrpQShv4gTGVBr6cqZND2h6vT1SKaV8ho8=","p3-17-08":"44trBwBDQ8OWbFZvDnzYiaZCompM/HVfd2MgwcEfnCY=","p3-17-09":"X84IIyGeDKXeX3+uEuOiEVuGorw4hdpacGBktVBJoHc=","p3-17-10":"OGCUOLtPsv/cVRqk501H6S+BWgwk2okklH3mCiZ4CeA=","p3-17-11":"9xPgvYr/31pZfpLhyawpkxwdOFMDYZXwOTij05SOidc=","p3-17-12":"VB1prXcJEtPUZ3X1EmHxjgiSztXWyFsLXdNpr/epS3M=","p3-17-13":"/i0QxPWYnXAt2vuSyw+XBd2ajHRvzubzj9Mh2htOoUQ=","p3-17-14":"+NPbGs7wfamMhRJlmimiZ/HEcMhdQIhug9QAdQzRFGk=","p3-17-15":"RSWRfCWJzxuzHV0eY/838pWNG+0FvdP3zwVzRpk9qDE=","p3-17-16":"A3V4KQckMGyBzqkvpNpAgZKlHGOOHeLCT5wW1QJ3GH8=","p3-17-17":"DLgR6K8Vs1Zn6QqwrYazXeF3eKgQyy5spT9kdP5GNwE=","p3-17-18":"tObhE4An5NxgjoZIejnN9R8N14sMFUvU6i1yhwAPDUU=","p3-17-19":"FtMBge2FmTQqK9X97vEw1kO0PAn4Y2rqmdAKZxJ5cGI=","p3-17-20":"sUp7jbnjXrUSe5RqfAArqXbD+MpfEePoXCNbzKwegZA=","p3-17-21":"lodeMQkyXod8B2Ncr2KA8U22/uLGy2Omy246TeEoM5A=","p3-17-22":"Bb+2ktsKmez/rkbvuH3bBotTSWkVw6XXvo2m+NiPk2M=","p3-17-23":"AtISl1diDul4tPZcKGasZboH1a8o/7ejfVULHwpeifU=","p3-17-24":"stfbqcfuQYFNWY169cMMixAEp1s/45O6i7nJCnv0pls=","p3-17-25":"AvQwE2c/B1ebdrQcGModJLfXLm4OZUUiqiPFqz7FO7Q=","p3-17-26":"qeKoMNtUgxSZ4+lS567Urf+cOu8XtMGOEwIWskvkKkc=","p3-17-27":"OOzyzwnomtM/X3cW4cjobRO7PxD5wMPeZXU26nuWtE0=","p3-17-28":"0R8IVDTrrU1+mObVFDIZqWulDpQMrf8fquUcbOnXR5E=","p3-17-29":"0O36yTRYAz2DtCaESxSHICxZ0Fsh15RJyOaBkZK6BdA=","p3-17-30":"csmdBSUH+qgykOpdxDYl2VU8GSc/NIa1RAcNKfpB/5E=","p3-17-31":"DyKYtY6WaQQr5VfMQ7EgUaOx0YqyE9v2mDZTnPpzJH0=","p3-17-32":"fhNHeRCKHgfRkhMq1jNrzDa/1QkaAR7PfX38Myay7zo=","p3-17-33":"AjBVR8U2VeEdDmwOhdG5g6S/QfeK37CEobXvlmev4mg=","p3-17-34":"bz4r46viYxDdKMub1Z2Sh4MEdMq4XcypPN5OGi5NfJo=","p3-17-35":"H0JpisUYVjwNvdHkyzNnxd+mjeU8CUy08TmLEfLLFJ0=","p3-17-36":"cR+IwCSjvaMA5YUZpmu58hu1Kiwb+Xt+RHdoKZjF0RA=","p3-17-37":"Nc9Q10m7Pcg3KPHTzQ/i/PtgPKZaEzzJri3kQ+5Klxg=","p3-17-38":"K+G7hDw/NRG9yacgkP9q2VS7pM2oRIOHvYY0bxF1nmA=","p3-17-39":"EK0+dHvMgdL9VDk1WgoyBDBJEOSh4lh1tEqSnbpdJfM=","p3-17-40":"8lMuz4ioOLFYeQItt9027NXx1ycFN+KEpamTchRL9Ko=","p3-17-41":"83o6Ry+GmDSM8SwhcDh6AcIOBwazQtUmgVuV11DlLt4=","p3-17-42":"P5CQ7HXG6whx06DoGvcsoCIhlnR96Jn3PcrXzkRDYAc=","p3-17-43":"RhNKQJX0VFrdx7Hlmo+mmvMmcWPeh2XKmM3Ms76fNNk=","p3-17-44":"I97bi+V40T0P2tmicrlE7C6fpqt80FYI3lEVucQNatw=","p3-17-45":"9cqfSTI3KGFV3twl9dt3H0SrA/NCuQUN/ZaXgYm/HWI=","p3-17-46":"urT0uw5w9OttyIjpz5UiPaCKXlofUwtJpNmeC2oJpzk=","p3-17-47":"SVFFu+Ol5w6EVFKmzyFuTjzseykn6W8UbnxF7BQF5mw=","p3-17-48":"e9bevlvGA2Qi9/6DA+vCsw+FOOwo0anCe7vjZC0avtU=","p3-17-49":"2nDtHx2nFBMvZv/NOspPRwaCQjLD3t4WMoQZKhL+bIo=","p3-17-50":"RTWOEHYFZZwD78ssxG1ETwGZ3oFVc8fw7wfCKumr2uQ=","p3-17-51":"4fsi9Bk9Xwb9gN1B+QxR2zl101xQGy8iG4Aw5GYwXrw=","p3-17-52":"MjZfbyuRT8DaC7klT8GBIaLC8TmmWgEGATN1AsieZqs=","p3-17-53":"1xUC883XtQ1GTcq5fcTuk4VUOs4Kdfyk+n6JyO8+CLY=","p3-17-54":"saAtJphLXEwnPpkiS66M7jyHqG8UYaL70kbfApQ24o0=","p3-17-55":"dKgbKvY3xBU6JE8Pmhz4Cbb8a6hbPa0LTSIJNRG3TKg=","p3-17-56":"D6JsvbCrzJ/aH4TlW1kEDmYwcG5Sr6cy4Gw+FdHhMmc=","p3-17-57":"OIrKHDzyTqng49IYFu0jvm72VsuZwxzo1sOQ3+qOwUY="}});
;
'use strict';

// Construct a new, bounded record from the public study client. In particular,
// profile labels, local feedback, comments and future fields never cross over.
window.CleanProfile = (() => {
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const own = (v,k) => map(v) && Object.hasOwn(v,k) ? v[k] : undefined;
  const bool = v => typeof v === 'boolean';
  const int = (v,limit) => Number.isSafeInteger(v) && v >= 0 && v < limit;
  const day = d => int(d,3000000);
  const stamp = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
  const firstTopics = ['Number systems','Signed integers','Character encoding','Images','Sound sampling','Data compression'];
  const cardSizes = [4,4,3,5,4,4];
  const firstCards = cardSizes.flatMap((n,i)=>Array.from({length:n},(_,j)=>10*i+j));
  const card = id => firstCards.includes(id) || window.GuestRecall?.networks?.cards.includes(id);
  const skill = id => int(id,24) || window.GuestRecall?.networks?.skills.includes(id);
  const size = id => skill(id) ? (id>=24 ? 4 : id === 0 || id === 16 ? 9 : 16) : window.GuestTransfer?.items[id]?.length;
  const set = (obj,key,value) => { if (value !== undefined) obj[key] = value; };

  function homework(source,week) {
    const fail = () => { throw new Error('Invalid homework history.'); };
    if (!map(source) || source.id !== week.id || !Array.isArray(source.versions) || source.versions.length > 100) fail();
    const versions = [];
    for (const row of source.versions) {
      if (!map(row) || row.version !== versions.length+1 || !stamp(row.submitted)) fail();
      const answers = {};
      for (const {id} of week.items) {
        const raw = own(row.answers,id);
        if (typeof raw !== 'string' || week.validate(id,raw)) fail();
        answers[id] = raw;
      }
      versions.push({version:row.version,submitted:row.submitted,answers});
    }
    const result = {id:week.id,versions,draft:null};
    const d = source.draft;
    if (map(d) && d.base === versions.length && versions.length < 100 && map(d.answers) &&
        week.items.some(q => q.id === d.current) && bool(d.reviewing) && stamp(d.updated)) {
      const answers = {};
      for (const {id} of week.items) {
        const raw = own(d.answers,id);
        if (raw !== undefined && (typeof raw !== 'string' || !week.safeDraft(id,raw))) return result;
        answers[id] = raw ?? '';
      }
      result.draft = {base:d.base,answers,current:d.current,reviewing:d.reviewing,updated:d.updated};
    }
    return result;
  }

  function misses(values,id,practice) {
    const result = [];
    if (!Array.isArray(values)) return result;
    for (const m of values.slice(0,size(id))) {
      if (!map(m) || !int(m.index,size(id)) || !bool(m.corrected) || result.some(r=>r.index===m.index)) continue;
      if (practice && (!int(m.via,16) || !m.via)) continue;
      const row = {index:m.index,corrected:m.corrected};
      if (practice) row.via = m.via;
      if (practice && id<24 && window.RepairCoach?.valid(id,m.index,own(m,'repair'))) row.repair=m.repair;
      result.push(row);
    }
    return result;
  }

  function history(values,validId) {
    if (!Array.isArray(values) || values.length > 3) return;
    const rows = [];
    for (const r of values) {
      if (!map(r) || !validId(r.id) || !int(r.index,size(r.id)) || !bool(r.correct)) return;
      const row = {id:r.id,index:r.index,correct:r.correct,scheduled:r.scheduled===true};
      if (!rows.length && values.length<3 && r.total===values.length) row.total=values.length;
      if (bool(r.hintUsed)) row.hintUsed = r.hintUsed;
      rows.push(row);
    }
    return rows;
  }

  function session(raw,key,title,validId,topics) {
    if (!map(raw) || !day(raw.day) || !Array.isArray(raw.ids) || !raw.ids.length || raw.ids.length > 5 ||
        !Array.isArray(raw.results) || raw.results.length > raw.ids.length ||
        !int(raw.pos,raw.ids.length+1) || ![raw.pos,raw.pos+1].includes(raw.results.length)) return;
    const ids = [...raw.ids], results = [...raw.results];
    const saved = key==='saved';
    const cards = key.startsWith('card') || (saved && raw.cards===true);
    if (!results.every(bool) || new Set(ids).size !== ids.length || !ids.every(cards ? card : validId)) return;
    if (raw.cards!==undefined && raw.cards!==cards) return;
    // Topic slots must not resume a different topic's (or chapter's) work.
    // Daily and scheduled sets can legitimately span more than one chapter.
    if (key.startsWith('skills-') && !ids.every(id=>skill(id) && key==='skills-'+Math.floor(id/4))) return;
    if (key.startsWith('cards-') && !ids.every(id=>key==='cards-'+Math.floor(id/10))) return;
    if (saved && ids.length!==1) return;
    if (key === 'daily' && ids.length !== 3) {
      if (ids.length>3 || raw.target!==ids.length) return;
      title='Daily practice';
    }
    const scheduled = saved ? [] : ids.filter(id => Array.isArray(raw.scheduled) && raw.scheduled.includes(id));
    if (!saved && raw.title === 'Review') title = 'Review';
    else if (key === 'single' && ['Homework review','Retry','Extra practice'].includes(raw.title)) title = raw.title;
    const optional = saved || raw.optional === true || key === 'extra' || (!cards && title === 'Review');
    if (key === 'focus') {
      const topic = Math.floor(ids[0]/4);
      if (raw.cards || optional || raw.scheduled?.length || !ids.every(id=>skill(id) && Math.floor(id/4)===topic)) return;
      title = topics[topic];
    }
    const clean = {day:raw.day,ids,cards,pos:raw.pos,results,title,scheduled,optional};
    if (key==='daily' && ids.length<3) clean.target=ids.length;
    if (cards) return clean;
    const current = ids[raw.pos];
    if (current !== undefined && int(raw.item,size(current))) clean.item = raw.item;
    if (clean.item !== undefined && bool(raw.hintUsed)) clean.hintUsed = raw.hintUsed;
    if (results.length > raw.pos && scheduled.includes(current) && raw.reviewed === true) clean.reviewed = true;
    // A saved result without its question would show feedback for a different item.
    if (results.length > raw.pos && clean.item === undefined) return;
    for (const id of ids) {
      const index = own(raw.variants,id);
      if (int(index,size(id))) (clean.variants ??= {})[id] = index;
    }
    if (key === 'daily') {
      const rows = history(raw.history,validId);
      if (rows && rows.length === results.length && rows.every((r,i) => r.id===ids[i] && r.correct===results[i])) {
        clean.history = rows;
      }
    }
    return clean;
  }

  function evidence(target,source) {
    if (source.assisted === true && target.stage < 3) target.assisted = true;
    if (int(source.independent,target.stage+1)) target.independent = source.independent;
  }

  function copy(state) {
    if (!map(state)) throw new Error('Invalid local profile.');
    const week = window.WeekOne;
    const clean = {days:[],passed:{},cards:{},cardReviews:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}};
    const networks = window.GuestRecall?.networks;
    const topics = networks ? firstTopics.concat(window.GuestNetworks.topics.map(t=>t.name)) : firstTopics;
    const skills = [...Array(24).keys(),...(networks?.skills || [])];
    if (networks && own(state,'chapter')===2) clean.chapter = 2;
    if (networks?.paper3 && own(state,'chapter')===3) clean.chapter = 3;
    const chapter=own(state,'chapter');
    if ([4,5].includes(chapter) && networks && window.GuestNetworks.labelFor?.(chapter)) clean.chapter=chapter;
    // Self-assessments carry only the question ID and most recent score.
    // Never copy a response, a file name or the marking material.
    const past=own(state,'pastScores');
    if(map(past)){
      const scores={};
      let count=0;
      for(const id of Object.keys(past)){
        if(!/^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(id))continue;
        const pair=past[id];
        if(!Array.isArray(pair)||pair.length!==2||!int(pair[1],76)||!pair[1]||!int(pair[0],pair[1]+1))continue;
        scores[id]=[pair[0],pair[1]];
        if(++count===970)break;
      }
      if(count)clean.pastScores=scores;
    }
    if (['daily','skip'].includes(own(state,'guide'))) clean.guide = state.guide;
    const marks = window.StudyMarks?.list(state);
    if (marks?.length) clean.marks = marks;
    set(clean,'reasoning',window.ReasoningLog?.copy(state));
    set(clean,'labs',window.LabLog?.copy(state));
    const studio = window.StudioLog?.list(state);
    if (studio && (studio.mine.length || studio.plays.length)) clean.studio = studio;
    const rounds=window.ReviewSets?.clean(state);
    if(rounds&&Object.keys(rounds).length)clean.topicRounds=rounds;
    // A confirmed first choice stays locked while the follow-up is open.
    // Accept only the two canonical case prefixes and a bounded option.
    const pending = own(state,'reasoningPending');
    if (map(pending)) {
      for (const prefix of ['b','e']) {
        for (let id=0; id<18; id++) {
          const choice = own(pending,prefix+id);
          if (int(choice,4)) (clean.reasoningPending ??= {})[prefix+id] = choice;
        }
      }
    }
    // Warm-up v1 has four variants per topic. Look up only the exact keys
    // 0 through 31, so strings like "01" never become a different attempt.
    const warmups = own(state,'warmupMisses');
    for (let key=0; key<32; key++) {
      const corrected = own(warmups,key);
      if (bool(corrected)) (clean.warmupMisses ??= {})[key] = corrected;
    }
    if (own(state,'homework') != null) clean.homework = homework(state.homework,week);
    const versions = clean.homework?.versions || [];
    const fields = new Set();
    for (const {id} of week.items) {
      if (!versions.some(v => !week.check(id,v.answers[id]))) continue;
      fields.add(id);
      const retry = own(state.hwRetry,id), progress = own(state.followUps,id);
      const submitted = v => int(v,versions.length+1) && v > 0;
      if (map(retry) && submitted(retry.version) && bool(retry.correct) && day(retry.day)) {
        (clean.hwRetry ??= {})[id] = {version:retry.version,correct:retry.correct,day:retry.day};
      }
      if (map(progress) && submitted(progress.start) && day(progress.day) && int(progress.stage,4) &&
          int(progress.index,size(id))) {
        (clean.followUps ??= {})[id] = {start:progress.start,day:progress.day,stage:progress.stage,
          index:progress.index,misses:misses(progress.misses,id,false)};
        evidence(clean.followUps[id],progress);
      }
    }
    const validId = id => skill(id) || fields.has(id);
    // One in-progress hinted prompt per skill. Never retain hint text.
    for (const id of [...skills,...fields]) {
      const marked = own(state.reviewHints,id);
      if (map(marked) && day(marked.day) && int(marked.index,size(id))) {
        (clean.reviewHints ??= {})[id] = {day:marked.day,index:marked.index};
      }
    }
    if (Array.isArray(state.days)) {
      clean.days = [...new Set(state.days.slice(-90).filter(day))];
      for (const d of clean.days.slice(-7)) {
        const rows = history(own(state.logs,d),validId);
        if (rows?.length===3 || (rows?.length && rows[0].total===rows.length)) clean.logs[d] = rows;
      }
    }
    for (const id of skills) {
      const wins = own(state.skillWins,id);
      if (Array.isArray(wins) && wins.length<=3 && new Set(wins).size===wins.length &&
          wins.every(i=>int(i,size(id)))) (clean.skillWins ??= {})[id] = wins.slice();
      const recent = own(state.recent,id), tries = own(state.tries,id), r = own(state.reviews,id);
      if (own(state.passed,id) === true) clean.passed[id] = true;
      if (int(recent,size(id))) clean.recent[id] = recent;
      if (int(tries,10000000)) clean.tries[id] = tries;
      if (map(r) && day(r.day) && int(r.stage,4) && int(r.lastItem,size(id)) && int(r.sourceItem,size(id)) &&
          r.due === (r.stage === 3 ? null : r.day + (r.assisted === true ? 1 : [1,3,7][r.stage]))) {
        clean.reviews[id] = {day:r.day,stage:r.stage,due:r.due,lastItem:r.lastItem,sourceItem:r.sourceItem};
        if (Array.isArray(own(r,'used'))) {
          const used = window.GuestRecall.rotation(id,r);
          if (used.length) clean.reviews[id].used = used;
        }
        evidence(clean.reviews[id],r);
      }
      const previous = misses(own(state.skillMisses,id),id,true);
      if (previous.length) (clean.skillMisses ??= {})[id] = previous;
    }
    if (int(own(state.tries,'bonus'),10000000)) clean.tries.bonus = state.tries.bonus;
    for (const id of [...firstCards,...(networks?.cards || [])]) {
      const known = own(state.cards,id), r = own(state.cardReviews,id);
      if (bool(known)) clean.cards[id] = known;
      if (own(state.cardMisses,id) === true) (clean.cardMisses ??= {})[id] = true;
      if (map(r) && day(r.day) && day(r.due) && int(r.stage,5) && known === (r.stage > 0) &&
          r.due > r.day && r.due - r.day <= [1,1,3,7,14][r.stage]) {
        clean.cardReviews[id] = {day:r.day,stage:r.stage,due:r.due};
      }
    }
    // Only numeric day → known card IDs may cross the profile boundary.
    // Use validated ratings as the upper bound even on a device with a
    // different clock. Local profile names or arbitrary metadata stay local.
    if (map(state.goalCards)) {
      const last = Math.max(0,...Object.values(clean.cardReviews).map(r=>r.day));
      const saved = window.GuestCards.calendar({...clean,goalCards:state.goalCards},last);
      if (Object.keys(saved).length) clean.goalCards = saved;
    }
    // Optional class decks use stable PR IDs, separate from numbered goals.
    // Retain a withdrawn card's dates for a possible later republication.
    if (map(state.paperCards) && window.ClassCloud?.g12) {
      for (const id of window.PaperCardPack?.ids || []) {
        const r = own(state.paperCards,id);
        if (!map(r) || !day(r.day) || !day(r.due) || !int(r.stage,5) ||
            r.due <= r.day || r.due-r.day > [1,1,3,7,14][r.stage]) continue;
        (clean.paperCards ??= {})[id] = {day:r.day, stage:r.stage, due:r.due};
      }
    }
    if (map(state.paperRound) && window.ClassCloud?.g12) {
      const round=window.P3Round?.clean(state.paperRound);
      if (round && Object.keys(round).length) clean.paperRound=round;
    }
    // Similar examples store practice outcomes only. A response, a draft or
    // a teacher comment must never enter the progress payload through here.
    if (map(state.g12Recall)) {
      const entries=window.G12Recall?.clean(state.g12Recall);
      if (entries && Object.keys(entries).length) clean.g12Recall=entries;
    }
    if (map(state.networkChecks)) {
      const entries=window.NetworkExplain?.clean(state.networkChecks);
      if (entries && Object.keys(entries).length) clean.networkChecks=entries;
    }
    // Scene unlocks are cosmetic. Never copy an asset URL,
    // profile name or arbitrary nested fields from a browser.
    if (map(state.scenes)) {
      const scenes = state.scenes;
      const run = [3,7].includes(scenes.run) ? scenes.run : 0;
      const available = ['meadow'];
      if (firstTopics.some((_,i)=>[0,1,2,3].every(j=>clean.passed[4*i+j])) ||
          networks?.complete(clean.passed)) available.push('coast');
      if (run>=3) available.push('grove');
      if (run>=7) available.push('starlight');
      const choice = available.includes(scenes.choice) ? scenes.choice : 'meadow';
      const seen = available.filter(id=>id!=='meadow' && Array.isArray(scenes.seen) && scenes.seen.includes(id));
      if (available.length>1) clean.scenes = {choice,run,seen};
    }
    const titles = {daily:'Daily three',extra:'Extra practice',scheduled:'Mistake review',review:'Review',focus:'Practice',saved:'Saved',
      single:'Mistake review',apply:'Apply it',cardReview:'Card review',cardMistake:'Flashcard',cardGoal:'One flashcard'};
    topics.forEach((title,i) => { titles['skills-'+i] = titles['cards-'+i] = title; });
    for (const [key,title] of Object.entries(titles)) {
      set(clean.sessions,key,session(own(state.sessions,key),key,title,validId,topics));
    }
    return clean;
  }
  return Object.freeze({copy});
})();
;
'use strict';

// Presentation only. The host handles authentication, sync and sign-out.
window.StudentLogin = (() => {
  let cloud, sync = {message:'Checking sync…', error:false};

  function add(host, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    host.append(node);
    return node;
  }
  function button(host, cls, label, click) {
    const b = add(host, 'button', cls, label);
    b.type = 'button';
    b.onclick = click;
    return b;
  }
  function icon(host, path) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'student-icon');
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', path);
    svg.append(line);
    host.append(svg);
    return line;
  }
  function input(form, id, title, type, autocomplete) {
    const label = add(form, 'label', 'student-label', title);
    const field = add(form, 'input', 'student-input');
    label.htmlFor = field.id = id;
    field.type = type;
    field.autocomplete = autocomplete;
    field.autocapitalize = 'off';
    field.spellcheck = false;
    field.required = true;
    return field;
  }

  function guest(launch, ctx) {
    const panel = document.querySelector('#profiles');
    const existing = [...panel.children].filter(n => !n.classList.contains('profile-title'));
    launch.textContent = 'Sign in';
    launch.setAttribute('aria-label', 'Sign in or switch local profile');
    launch.setAttribute('aria-controls', panel.id);
    panel.classList.add('student-dialog');
    const heading = panel.querySelector('#profile-heading');
    heading.textContent = 'Student sign in';
    heading.tabIndex = -1;
    heading.autofocus = true;
    const bar = panel.querySelector('.profile-title');
    const back = button(bar, 'student-back', '', () => switchView(false));
    back.hidden = true;
    back.setAttribute('aria-label', 'Back to sign in');
    icon(back, 'M15 5 8 12 15 19');
    bar.prepend(back);
    const main = add(panel, 'section', 'student-body student-main');
    const form = add(main, 'form', 'student-login');
    form.method = 'dialog';
    form.noValidate = true;
    const code = input(form, 'student-code', 'Student code', 'text', 'username');
    code.placeholder = 'CS-XXXXXXXX';
    const password = input(form, 'student-password', 'Password', 'password', 'current-password');
    const field = add(form, 'div', 'student-password-field');
    field.append(password);
    const show = button(field, 'student-eye', '', () => reveal(password.type === 'password'));
    show.setAttribute('aria-controls', password.id);
    icon(show, 'M2 12Q6 5 12 5T22 12Q18 19 12 19T2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0');
    const slash = document.createElementNS('http://www.w3.org/2000/svg','path');
    slash.setAttribute('d', 'M4 4 20 20');
    show.firstElementChild.append(slash);
    function reveal(visible) {
      password.type = visible ? 'text' : 'password';
      slash.setAttribute('visibility', visible ? 'visible' : 'hidden');
      const label = visible ? 'Hide password' : 'Show password';
      show.setAttribute('aria-label', label);
      show.title = label;
    }
    reveal(false);
    let remember;
    if(ctx.canRemember){
      const label = add(form, 'label', 'student-remember');
      remember = add(label, 'input');
      remember.id = 'student-remember';
      remember.type = 'checkbox';
      remember.autocomplete = 'off';
      remember.checked = false;
      const copy = add(label, 'span', '', 'Keep me signed in for 30 days');
      add(copy, 'small', '', 'Only on your personal device.');
    }
    const warning = add(form, 'div', 'student-login-error');
    warning.setAttribute('role', 'alert');
    const submit = add(form, 'button', 'primary', 'Sign in');
    submit.type = 'submit';
    add(main, 'p', 'student-note', 'Your teacher sees completed goals. Copying local progress is optional.');
    const openLocal = button(main, 'student-open-local', 'Local profiles', () => switchView(true));
    icon(openLocal, 'M9 5 16 12 9 19');
    let transfer;
    if (location.origin === 'https://haoni0818.github.io' && /^https:\/\/[a-z0-9-]+\.web\.app\/$/.test(ctx.classSite)) {
      transfer = add(main, 'p', 'student-transfer');
      const link = add(transfer, 'a', '', 'Use the class site for 30-day sign-in.');
      link.href = ctx.classSite;
      link.rel = 'noreferrer';
      link.referrerPolicy = 'no-referrer';
      add(transfer, 'span', '', 'Guest progress stays here.');
    }

    // Keep the existing switcher, active code, create button and click handlers.
    const local = add(panel, 'section', 'student-body student-local');
    local.hidden = true;
    local.append(...existing);
    function switchView(profiles) {
      hidePassword();
      if (remember) remember.checked = false;
      warning.textContent = '';
      heading.textContent = profiles ? 'Local profiles' : 'Student sign in';
      main.hidden = profiles;
      local.hidden = back.hidden = !profiles;
      const current = profiles ? local : main;
      current.scrollTop = 0;
      if (panel.open) (profiles ? back : heading).focus({preventScroll:true});
    }
    function hidePassword() {
      password.value = '';
      reveal(false);
    }
    function busy(pending) {
      openLocal.disabled = pending;
      if (transfer) transfer.inert = pending;
      if (remember) remember.disabled = pending;
      code.disabled = password.disabled = show.disabled = submit.disabled = pending;
      submit.textContent = pending ? 'Signing in…' : 'Sign in';
      form.setAttribute('aria-busy', String(pending));
    }
    panel.addEventListener('close', () => {
      form.reset();
      switchView(false);
    });
    form.oninput = () => { warning.textContent = ''; };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      code.value = code.value.trim().toUpperCase();
      if (!/^CS-[A-Z0-9]{8}$/.test(code.value)) {
        warning.textContent = 'Enter CS- followed by eight letters or digits.';
        code.focus();
        return;
      }
      if (!password.value) {
        warning.textContent = 'Enter your password.';
        password.focus();
        return;
      }
      warning.textContent = '';
      busy(true);
      try {
        const result = ctx.login(code.value, password.value, remember?.checked === true);
        hidePassword();
        await result;
      } catch (error) {
        hidePassword();
        busy(false);
        if (!panel.open) return;
        warning.textContent = error?.message || 'Could not sign in. Try again.';
        password.focus();
      }
    };
  }

  // Keep the local profile switcher inactive until the account check finishes.
  function checking() {
    const launch = document.querySelector('#profile');
    const {disabled, textContent} = launch;
    launch.disabled = true;
    launch.textContent = 'Checking…';
    return () => {
      launch.disabled = disabled;
      launch.textContent = textContent;
    };
  }

  // Wait for a connection without opening a guest profile or displaying any
  // cached work. During an initial login the student may instead cancel it.
  function retryConnection(signOut) {
    return new Promise(resolve => {
      const panel = add(document.body, 'dialog', 'student-account student-reconnect');
      const body = add(panel, 'div', 'student-body');
      add(body, 'h2', '', 'Check your connection').id = 'student-reconnect-heading';
      panel.setAttribute('aria-labelledby', 'student-reconnect-heading');
      add(body, 'p', 'student-note', 'We couldn’t reach your account. Keep this tab open to retry automatically when you’re online.');
      const retry = button(body, 'primary', 'Retry', reconnect);
      retry.autofocus = true;
      button(body, 'student-signout', signOut ? 'Sign out' : 'Cancel', signOut || (() => finish(false)));
      function reconnect() { finish(true); }
      function finish(retry) {
        window.removeEventListener('online', reconnect);
        panel.close();
        panel.remove();
        resolve(retry);
      }
      panel.oncancel = event => {
        event.preventDefault();
        if (!signOut) finish(false);
      };
      panel.showModal();
      window.addEventListener('online', reconnect);
    });
  }

  function status(message, isError = false) {
    sync = {message, error:!!isError};
    if (!cloud) return;
    cloud.text.textContent = message;
    cloud.panel.classList.toggle('sync-error', sync.error);
    cloud.retry.hidden = cloud.banner.hidden = !sync.error;
    cloud.alert.textContent = sync.error ? message : '';
  }

  function account(launch, ctx) {
    const panel = add(document.body, 'dialog', 'student-account');
    panel.id = 'student-account';
    const title = add(panel, 'div', 'profile-title');
    add(title, 'h2', '', 'Student account').id = 'student-account-heading';
    panel.setAttribute('aria-labelledby', 'student-account-heading');
    button(title, 'student-close', '', () => panel.close()).setAttribute('aria-label', 'Close');
    const body = add(panel, 'div', 'student-body');
    const profile = add(body, 'section', 'student-sync');
    add(profile, 'strong', '', ctx.code);
    add(profile, 'span', '', ctx.remembered ? 'Remembered on this device' : 'Signed in for this tab only');
    const text = add(profile, 'span');
    text.setAttribute('role', 'status');
    const retry = button(profile, 'student-retry', 'Retry', retrySync);
    add(body, 'p', 'student-note', 'Your teacher can see which daily goals you complete while signed in. Sign out before leaving a shared device.');
    button(body, 'secondary student-change-password', 'Change password', () => {
      panel.close();
      window.StudentPassword.change();
    });
    button(body, 'student-signout', 'Sign out', () => ctx.logout());
    launch.textContent = ctx.code;
    launch.setAttribute('aria-label', 'Student account ' + ctx.code);
    launch.setAttribute('aria-controls', panel.id);
    launch.disabled = false;
    launch.onclick = () => panel.showModal();

    const banner = document.createElement('div');
    banner.className = 'student-sync-warning';
    document.querySelector('header').after(banner);
    const alert = add(banner, 'span');
    alert.setAttribute('role', 'alert');
    const retryOutside = button(banner, 'student-retry', 'Retry', retrySync);
    async function retrySync() {
      const previous = sync;
      retry.disabled = retryOutside.disabled = true;
      try {
        await ctx.retry();
      } catch {
        if (previous === sync) status('Sync failed. Check your connection and try again.', true);
      } finally {
        retry.disabled = retryOutside.disabled = false;
      }
    }
    cloud = {panel, text, retry, banner, alert};
    status(sync.message, sync.error);
  }

  function mount(ctx) {
    const launch = document.querySelector('#profile');
    if (launch.dataset.studentLogin) return;
    launch.dataset.studentLogin = ctx.code ? 'account' : 'guest';
    if (ctx.code) account(launch, ctx);
    else guest(launch, ctx);
  }

  return Object.freeze({mount, status, checking, retryConnection});
})();
;
'use strict';

// The offer follows a successful password login. A later change always asks
// for the current password again, even if this tab still has a valid session.
window.StudentPassword=(()=>{
  const cloud=window.ClassCloud;
  function add(host,tag,cls,text){
    const el=document.createElement(tag);el.className=cls;
    if(text)el.textContent=text;
    host.append(el);return el;
  }
  function edit(samePassword){
    const first=typeof samePassword==='function';
    if(document.querySelector('.student-password-panel[open]'))return;
    return new Promise(resolve=>{
      const panel=add(document.body,'dialog','student-password-panel');
      panel.setAttribute('aria-labelledby','student-password-heading');
      const content=add(panel,'div','password-content');
      const title=add(content,'h2','',first?'Set your password':'Change password');
      title.id='student-password-heading';
      const intro=add(content,'p','',first?'Keep your student code. Choose a password with at least 8 characters.':
        'Use at least 8 characters for your new password.');
      intro.id='password-requirements';
      const form=add(content,'form','password-form');
      form.method='dialog';form.noValidate=true;
      const username=add(form,'input','');username.autocomplete='username';
      username.value=cloud.code;username.readOnly=true;username.hidden=true;
      function field(label,id,auto){
        const box=add(form,'label','student-label',label);
        const el=add(box,'input','student-input');
        el.id=id;el.type='password';el.autocomplete=auto;
        el.required=true;el.spellcheck=false;el.autocapitalize='off';el.maxLength=auto==='new-password'?128:4096;
        return el;
      }
      const current=first?null:field('Current password','password-now','current-password');
      const next=field('New password','password-next','new-password');
      next.setAttribute('aria-describedby',intro.id);
      const again=field('Confirm new password','password-repeat','new-password');
      const status=add(form,'div','student-login-error');status.setAttribute('role','alert');
      const submit=add(form,'button','primary',first?'Set password':'Save changes');submit.type='submit';
      const cancel=add(form,'button','exit password-later',first?'Not now':'Cancel');cancel.type='button';
      const fields=[current,next,again].filter(Boolean);
      let pending=false;
      function clear(){for(const f of fields)f.value='';}
      function finish(saved){
        clear();panel.close();panel.remove();resolve(saved);
      }
      function error(el,message){
        status.textContent=message;el.focus();el.select();
      }
      cancel.onclick=()=>{if(!pending)finish(false);};
      panel.oncancel=e=>{e.preventDefault();if(!pending)finish(false);};
      form.onsubmit=async e=>{
        e.preventDefault();if(pending)return;
        if(current&&!current.value)return error(current,'Enter your current password.');
        if(Array.from(next.value).length<8||!next.value.trim())return error(next,'Choose at least 8 characters.');
        if(first?samePassword(next.value):current.value===next.value)return error(next,'Choose a different password.');
        if(next.value!==again.value)return error(again,'The new passwords do not match.');
        status.textContent='';pending=true;
        for(const el of [...fields,submit,cancel])el.disabled=true;
        const caption=submit.textContent;submit.textContent='Saving…';
        try{
          await cloud.changePassword(current?current.value:null,next.value);
        }catch(e){
          pending=false;
          for(const el of [...fields,submit,cancel])el.disabled=false;
          submit.textContent=caption;
          clear();
          error(current||next,e?.message||'Could not update your password. Sign in again and retry.');
          return;
        }
        clear();form.remove();
        title.textContent='Password changed';
        intro.textContent='Use your new password the next time you sign in.';
        const close=add(content,'button','primary',first?'Continue':'Done');
        close.type='button';close.onclick=()=>finish(true);
        panel.oncancel=e=>{e.preventDefault();finish(true);};close.focus();
      };
      panel.showModal();title.tabIndex=-1;title.focus({preventScroll:true});
    });
  }
  async function needed(){
    // An unavailable preference cannot lock students out of existing work.
    try{return await cloud.passwordPromptNeeded();}catch{return false;}
  }
  async function offer(samePassword,show){
    if(!(show??await needed())||!document.getElementById('profiles')?.open)return;
    await edit(samePassword);
    try{await cloud.dismissPasswordPrompt();}catch{}
  }
  return Object.freeze({needed,offer,change:()=>edit(null)});
})();
;
'use strict';

// A selection only updates this dialog. The caller gets a profile code solely
// through the explicit confirmation button and owns all data access.
window.ProfileImport = (() => {
  const add = (parent,tag,cls,text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  };
  const count = (n,unit) => n+' '+unit+(n === 1 ? '' : 's');

  function choose({candidates,code}) {
    return new Promise((resolve,reject) => {
      const dialog = add(document.body,'dialog','profile-import');
      dialog.setAttribute('aria-label','Copy local progress');
      const heading = add(dialog,'h2','import-heading','Bring your progress?');
      heading.tabIndex = -1;
      heading.autofocus = true;
      const intro = add(dialog,'p','import-intro','Choose only your own local profile for ');
      add(intro,'strong','',code);
      intro.append('.');
      const list = add(dialog,'div','import-list');
      list.setAttribute('role','radiogroup');
      list.setAttribute('aria-label','Profiles saved on this device');
      const selection = add(dialog,'div','import-selection');
      selection.setAttribute('role','status');
      const line = add(selection,'strong','import-target','No profile selected');
      const detail = add(selection,'p','import-detail');
      add(dialog,'p','import-note',
        'The original stays on this device. Comments stay here too.');
      const actions = add(dialog,'div','import-actions');
      let selected = null, settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        if (dialog.open) dialog.close();
        dialog.remove();
        if (value === undefined) reject(new Error('Cancelled'));
        else resolve(value);
      }
      function action(cls,title,handler) {
        const b = add(actions,'button',cls,title);
        b.type = 'button';
        b.onclick = handler;
        return b;
      }
      const confirm = action('primary import-confirm','Copy my progress',() => {
        if (selected?.radio.checked && !confirm.disabled) finish(selected.id);
      });
      confirm.disabled = true;
      action('import-fresh','Start fresh',() => finish(null));
      action('import-cancel','Cancel',() => finish());
      detail.textContent = 'Start fresh to sign in without copying anything.';
      for (const item of candidates) {
        const option = add(list,'label','import-option');
        option.dataset.id = item.id;
        const radio = add(option,'input','import-radio');
        radio.type = 'radio';
        radio.name = 'local-profile';
        radio.value = item.id;
        radio.autocomplete = 'off';
        const body = add(option,'span','import-body');
        const header = add(body,'span','import-code');
        add(header,'strong','',item.id);
        if (item.current) add(header,'small','import-current','Current');
        add(body,'span','import-stats',[
          count(item.days,'check-in'), count(item.attempts,'answer'), count(item.cards,'card')
        ].join(' · '));
        const homework = item.version ? 'Homework V'+item.version : 'No submission';
        add(body,'span','import-stats',homework+(item.draft?' · Draft saved':'')+
          (item.marks?' · '+count(item.marks,'marked item'):''));
        if (item.warmups) add(body,'span','import-stats',count(item.warmups,'warm-up')+' in Mistakes');
        if (item.cases) add(body,'span','import-stats',count(item.cases,'reasoning case')+' tried');
        if (item.unfinished) add(body,'span','import-stats',count(item.unfinished,'unfinished case'));
        if (item.labs) add(body,'span','import-stats',count(item.labs,'lab')+' tried');
        if (item.examples) add(body,'span','import-stats',count(item.examples,'short example')+' tried');
        if (item.studioCreated) add(body,'span','import-stats',count(item.studioCreated,'Studio question')+' created');
        if (item.studioPlayed) add(body,'span','import-stats',count(item.studioPlayed,'Studio question')+' tried');
        if (item.topics) add(body,'span','import-stats',count(item.topics,'review topic')+' practised');
        radio.onchange = () => {
          if (!radio.checked || settled) return;
          selected = {radio,id:item.id};
          line.textContent = item.id+' → '+code;
          detail.textContent = item.version
            ? 'Copy practice and homework to your account. Your teacher will receive submitted homework.'
            : 'Copy your progress to your account. Your teacher will receive homework when you submit it.';
          confirm.disabled = false;
        };
      }
      dialog.oncancel = event => {
        event.preventDefault();
        finish();
      };
      dialog.onclose = () => finish();
      try { dialog.showModal(); }
      catch (error) { dialog.remove(); reject(error); }
    });
  }
  return Object.freeze({choose});
})();
;
'use strict';

// A teacher sees only completion days for goals performed while signed in.
// An imported profile is a baseline, never a batch of class check-ins.
window.GoalSync=(()=>{
  const day=()=>Math.floor((Date.now()+28800000)/86400000);
  const flags=(state,d)=>Number(state?.days?.includes(d)===true)+
    (Number.isInteger(state?.goalCards?.[d])?2:0);
  let syncing=()=>false;
  function start(api,key,confirmed){
    const account=api.code;
    let stamp=day(),pending=0,busy=false,stopped=false,timer;
    syncing=()=>!stopped&&stamp===day()&&api.code===account&&!!pending;
    try{
      const old=JSON.parse(sessionStorage.getItem(key));
      if(old?.day===stamp&&[1,2,3].includes(old.flags))pending=old.flags;
      else sessionStorage.removeItem(key);
    }catch{}
    function persist(){
      try{
        if(pending)sessionStorage.setItem(key,JSON.stringify({day:stamp,flags:pending}));
        else sessionStorage.removeItem(key);
      }catch{} // A storage limit must not prevent the main progress sync.
    }
    function rollover(){
      if(day()===stamp)return;
      stamp=day();pending=0;clearTimeout(timer);persist();
    }
    // Called only for new student edits. Login, imports and remote refresh
    // bypass this hook. Never compare by card truthiness, as card 0 is valid.
    function capture(before,after){
      if(stopped||api.code!==account)return;
      rollover();
      const next=flags(after,stamp);
      if(!next)return;
      const added=next&~flags(before,stamp);
      if(added){pending|=added;persist();}
    }
    async function flush(){
      if(stopped||api.code!==account||busy||!pending)return;
      rollover();
      const d=stamp,send=pending&flags(confirmed(),d);
      if(!send)return;
      busy=true;
      clearTimeout(timer);
      let ok=false;
      try{await api.writeGoals(d,!!(send&1),!!(send&2));ok=true;}
      catch{} // A missing report must never undo a saved lesson or assignment.
      finally{busy=false;}
      if(stopped||api.code!==account)return;
      if(ok&&d===stamp){pending&=~send;persist();window.WeeklyGoal?.refresh();}
      if(pending){
        if(ok)flush();
        else timer=setTimeout(flush,60000);
      }
    }
    function stop(){
      stopped=true;clearTimeout(timer);pending=0;persist();
      if(api.code===account)window.WeeklyGoal?.forget?.();
    }
    return Object.freeze({capture,flush,stop});
  }
  return Object.freeze({start,pending:()=>syncing()});
})();
;
'use strict';

// A weekly receipt is separate from the personal daily log and streak.
// Only the signed-in account may request one, and only the server confirms it.
window.WeeklyGoal=(()=>{
  const settings=Object.freeze({target:5,pilot:false});
  const day=()=>Math.floor((Date.now()+28800000)/86400000);
  const date=d=>new Date(d*86400000);
  const label=(d,full=false)=>date(d).toLocaleDateString('en-GB',{
    timeZone:'UTC',weekday:'short',...(full?{day:'numeric',month:'short'}:{})
  });
  const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  function eligibility(snapshot){
    const {today,monday,days,startsAt}=snapshot;
    const start=Math.max(monday,startsAt??monday);
    const completed=new Map(days.map(item=>[item.day,item]));
    const used=days.filter(r=>r.kind==='makeup').length;
    const normal=completed.get(today)?.kind==='normal';
    const missing=[today-2,today-1].filter(d=>d>=start&&!completed.has(d));
    return {normal,used,completed,missing,options:normal&&used<2?missing:[]};
  }

  // Reserve distinct pools for today and each of the two possible catch-ups.
  // A midweek reload, another tab or a changed attempt count cannot move the
  // same card or a skill into a second catch-up on that day.
  function plan(state,topics,today,target){
    const group=today-target;
    if(!Number.isInteger(group)||group<0||group>2)return;
    const cards=[],pool=[];
    topics.forEach((topic,i)=>{
      if(!window.GuestNetworks.inChapter(state,i))return;
      topic.cards.forEach((_,j)=>cards.push(10*i+j));
      topic.skills.forEach((_,j)=>pool.push(4*i+j));
    });
    const slice=items=>items.filter((_,i)=>(i+today)%3===group);
    const used=new Set((state.logs?.[today]||[]).map(r=>r.id));
    const rotate=list=>list.length?list.slice(today%list.length).concat(list.slice(0,today%list.length)):[];
    const skills=rotate(slice(pool)).filter(id=>!used.has(id));
    const missed=id=>state.skillMisses?.[id]?.some(m=>!m.corrected)?1:0;
    skills.sort((a,b)=>missed(b)-missed(a)||(state.tries?.[a]||0)-(state.tries?.[b]||0));
    const ids=[];
    const take=fn=>{
      const id=skills.find(id=>!ids.includes(id)&&fn(id));
      if(id!==undefined)ids.push(id);
    };
    if(state.chapter===3){take(id=>id<84);take(id=>id>=84);}
    while(ids.length<3&&ids.length<skills.length)take(()=>true);
    const avoid=new Set(ids.flatMap(id=>window.GoalCard.cardsFor(id)));
    const choices=rotate(slice(cards)).filter(id=>id!==state.goalCards?.[today]);
    choices.sort((a,b)=>Number(avoid.has(a))-Number(avoid.has(b))||
      Number(state.cardReviews?.[a]?.day===today)-Number(state.cardReviews?.[b]?.day===today)||
      Number(state.cards?.[b]===false)-Number(state.cards?.[a]===false));
    const card=choices[0];
    if(ids.length!==3||card===undefined)return;
    const variants={};
    for(const id of ids){
      const bank=topics[Math.floor(id/4)].skills[id%4].items;
      const index=window.GuestRecall.pick(state,id,today,bank.length);
      if(!bank[index])return;
      variants[id]=index;
    }
    return {card,ids,variants};
  }

  // Retain only a finished round's receipt key in this tab so a lost reply
  // can be retried without another lesson. No answers or profile data.
  const storageKey=api=>'cs-weekly-receipt:'+location.pathname+':'+api.code;
  let pending=null,view=null;
  function pendingFor(api){
    const key=storageKey(api);
    if(pending?.key===key&&pending.today===day())return pending;
    try{
      const saved=JSON.parse(sessionStorage.getItem(key));
      if(saved?.today===day()&&Number.isInteger(saved.target)&&saved.target>=day()-2&&
          saved.target<=day()&&/^[0-9a-f]{32}$/.test(saved.round))
        return pending={key,today:saved.today,target:saved.target,round:saved.round};
      sessionStorage.removeItem(key);
    }catch{}
    return null;
  }
  function drop(receipt){
    if(!receipt||pending!==receipt)return;
    pending=null;
    try{sessionStorage.removeItem(receipt.key);}catch{}
  }
  function send(api,receipt){
    if(receipt.busy)return receipt.busy;
    const {today,target,round,key}=receipt;
    receipt.busy=(async()=>{
      if(today!==day()||!api.code||key!==storageKey(api))throw Error();
      let snapshot;
      try{
        if(target===today){
          await api.writeGoals(today,true,true);
          snapshot=await api.attendance();
        }else snapshot=await api.checkIn(target,{daily:3,card:1,round});
      }catch{
        // The commit may have reached the server even if its reply did not.
        if(today!==day()||!api.code||key!==storageKey(api))throw Error();
        snapshot=await api.attendance();
      }
      if(!api.code||key!==storageKey(api)||!snapshot.days.some(d=>d.day===target))throw Error();
      drop(receipt);return snapshot;
    })().finally(()=>{receipt.busy=null;});
    return receipt.busy;
  }
  function complete(round){
    const api=window.ClassCloud;
    if(!api?.code||round.account!==api.code||round.today!==day())return;
    if(round.save)return;
    const {today,target}=round;
    const receipt=pending={key:storageKey(api),today,target,round:nonce()};
    try{sessionStorage.setItem(receipt.key,JSON.stringify({today,target,round:receipt.round}));}catch{}
    // The third answer has already been checked. Start saving immediately,
    // even if the student leaves the explanation without opening results.
    round.save=send(api,receipt).catch(()=>null);
  }
  async function result(container,round,{add,button,home}){
    const api=window.ClassCloud;
    const active=()=>container.isConnected&&api?.code===round.account;
    const status=add(container,'p','week-saving','Saving check-in…');
    status.setAttribute('role','status');
    const retry=button(container,'secondary','Retry check-in',async()=>{
      if(!active())return;
      const saved=pendingFor(api);
      if(saved?.target!==round.target)return home();
      retry.disabled=true;status.textContent='Checking your account…';
      await present(send(api,saved).catch(()=>null));
    });
    retry.hidden=true;
    button(container,'primary','Back to today',home);
    async function present(saving){
      const data=await saving;
      if(!active())return;
      const expired=day()!==round.today;
      retry.disabled=false;retry.hidden=!!data||expired;
      status.textContent=data?label(round.target,true)+' saved · '+data.days.length+' / '+settings.target+' days this week'+
        (round.target===round.today?'':' · Streak unchanged'):
        expired?'A new day has started. Check your week on Today.':'Receipt not confirmed. Retry or return to Today to check.';
    }
    await present(round.save);
  }
  // Go through the ordinary flashcard and question players in a separate
  // session. Clear the visible reference whenever that view is unmounted.
  function refresh(){return view?.isLive()?view.update():undefined;}
  function stop(){view=null;}
  function forget(){
    stop();
    if(window.ClassCloud?.code)drop(pendingFor(window.ClassCloud));
  }
  function mount(week,{today,state,topics,add,button,openDay,home,lineIcon,begin,available}){
    const api=window.ClassCloud;
    if(!api?.code||typeof api.attendance!=='function'||!week)return;
    const account=api.code;
    let generation=0;
    const isLive=()=>view===here&&week.isConnected&&api.code===account;
    const here=view={update,isLive};
    week.classList.add('weekly-goal');
    week.setAttribute('aria-label','This week · Monday to Sunday in Shanghai');
    const summary=week.querySelector('.goal-run span');
    if(summary?.textContent==='Last 7 days'){
      summary.textContent='My progress';
      summary.parentNode.setAttribute('aria-label','View your last 7 days');
    }
    const info=add(week,'div','weekly-info');
    const title=add(info,'strong','weekly-total','This week');
    const note=add(info,'span','weekly-message','Checking your attendance…');
    note.setAttribute('role','status');
    const strip=week.querySelector('.goal-dates');
    strip.replaceChildren();
    const actions=add(week,'div','weekly-actions');
    function show(data){
      if(!isLive())return;
      const {normal,used,completed,missing,options}=eligibility(data);
      week.querySelector('.weekly-help')?.remove();
      const n=completed.size;
      title.textContent=(settings.pilot?'Weekly pilot':'This week')+' · '+n+'/'+settings.target+' days';
      title.classList.toggle('weekly-done',n>=settings.target);
      strip.replaceChildren();actions.replaceChildren();
      for(let i=0;i<7;i++){
        const d=data.monday+i;
        const receipt=completed.get(d);
        const made=receipt?.kind==='makeup';
        const hasLog=state.days.includes(d)||Number.isInteger(state.goalCards?.[d]);
        const stamp=add(strip,hasLog?'button':'div','goal-day');
        if(d===today)stamp.setAttribute('aria-current','date');
        const status=made?'Made up on '+label(receipt.completedDay,true):receipt?'Checked in':
          d>today?'Upcoming':d<data.startsAt?'Before the start':hasLog?'Practice recorded':'No check-in';
        stamp.title=label(d,true)+' · '+status;
        stamp.setAttribute('aria-label',stamp.title+(hasLog?'. View practice':''));
        if(hasLog){stamp.type='button';stamp.onclick=()=>openDay(d);stamp.setAttribute('aria-haspopup','dialog');}
        else stamp.setAttribute('role','img');
        add(stamp,'span','goal-weekday',d===today?'Today':label(d));
        const mark=add(stamp,'span','goal-stamp '+(made?'weekly-made':receipt?'full':hasLog?'partial':'empty'));
        if(receipt)lineIcon(mark,made?'retry':'check');
        else mark.textContent=date(d).getUTCDate();
      }
      const waiting=pendingFor(api);
      if(waiting&&(completed.has(waiting.target)||waiting.target<today&&used>=2))drop(waiting);
      else if(waiting){
        note.textContent='Your '+label(waiting.target)+' check-in needs confirmation.';
        button(actions,'weekly-make','Retry save',async e=>{
          e.currentTarget.disabled=true;
          try{show(await send(api,waiting));}catch{update();}
        });
        return;
      }
      if(today<data.startsAt){
        note.textContent='Starts '+label(data.startsAt,true);return;
      }
      const local=state.days.includes(today)&&Number.isInteger(state.goalCards?.[today]);
      note.textContent=!normal?'Complete both daily goals to check in.':
        n>=settings.target?'Weekly goal reached.':used?'Made up '+used+' / 2 · Streak unchanged.':'Checked in today.';
      const launch=d=>{
        if(!isLive()||day()!==today)return home();
        const content=plan(state,topics,today,d);
        if(!content){note.textContent='Change chapter to find another practice set.';return;}
        begin({...content,target:d,today,account,title:d===today?'Check in today':'Make up '+label(d)});
      };
      if(normal&&options.length){
        for(const d of options)button(actions,'weekly-make','Make up '+label(d),()=>launch(d));
      }else if(!normal&&local&&window.GoalSync?.pending()){
        note.textContent='Waiting for today’s check-in to sync…';
      }else if(!normal&&(local||!available)){
        note.textContent=local?'Today’s check-in is not confirmed.':'Complete a fresh set for today.';
        button(actions,'weekly-make','Check in with a new set',()=>launch(today));
      }else if(!normal&&used<2&&missing.length){
        note.textContent='Finish today’s goals to unlock catch-up.';
      }
      if(used<2&&missing.length){
        const help=add(week,'details','weekly-help');
        add(help,'summary','','How catch-up works');
        add(help,'p','','Finish today’s goals first. You can make up yesterday or the day before, up to twice in the same Monday–Sunday week (Shanghai time). Each make-up takes one new flashcard and three questions. Your streak stays the same.');
      }
    }
    async function update(){
      const token=++generation;
      if(!isLive())return;
      try{
        if(day()!==today)return home();
        const data=await api.attendance();
        if(!isLive()||generation!==token)return;
        if(day()!==today)return home();
        if(data.today!==today)throw Error('Clock mismatch');
        show(data);
      }catch{
        if(!isLive()||generation!==token)return;
        note.textContent='Check-ins unavailable. Your practice still works.';
        actions.replaceChildren();button(actions,'weekly-make','Retry',update);
      }
    }
    update();
  }
  return Object.freeze({settings,eligibility,plan,mount,stop,forget,refresh,complete,result});
})();
;
'use strict';
// This adapter replaces LocalProfiles only in a signed-in Pages tab.
// Never write the account's working copy into a guest profile.
window.CloudProgress=(()=>{
  const api=window.ClassCloud;
  const display=(msg,warning=false)=>window.StudentLogin.status(msg,warning);
  const clean=value=>window.CleanProfile.copy(value);
  let head=null,current=null,busy=null,timer,blocked=false;
  let sending=null,checking=false,refresh,expired=false,goals,ended=false;
  const pendingKey=()=> 'cs-pending:'+new URL('./',location.href).pathname+':'+api.code;
  const encode=value=>JSON.stringify(clean(value));
  const latest=()=>head?.version||0;
  const dirty=()=>current!==null&&(sending!==null||current!==head?.payload);
  // The cloud layer has already revoked this tab. Hide account details
  // immediately and retain any unacknowledged snapshot for the same code.
  window.addEventListener?.('cs-session-ended',event=>{
    if(event.detail?.role!=='student'||ended)return;
    ended=expired=true;
    clearTimeout(timer);current=null;
    document.body?.replaceChildren();
    window.WeeklyStudent?.stop();
    window.PaperPack?.stop();
    window.PastPapers?.stop();
    window.G12Homework?.stop?.();
    location.reload();
  });
  function pending(payload){
    // A second answer may arrive before the first write is acknowledged.
    // Remember the exact in-flight snapshot only while it differs from the
    // newest one. Both are already filtered, tab-local account data.
    const sent=sending!==null&&sending!==payload?sending:undefined;
    sessionStorage.setItem(pendingKey(),JSON.stringify({revision:head?.revision||0,payload,sent}));
    current=payload;
  }
  async function drain(){
    if(blocked||expired)throw Error('Cannot sync this tab');
    clearTimeout(timer);
    if(busy)return busy;
    busy=(async()=>{
      while(dirty()){
        const source=sending??current;
        const data=JSON.parse(source),versions=data.homework?.versions||[];
        if(versions.length<latest())throw Error('Inconsistent history');
        const receipt=versions[latest()];
        // A guest import may contain multiple versions. Each immutable receipt
        // is committed with its own matching, recoverable snapshot.
        const last=versions.length<=latest()+1;
        if(!last){
          data.homework.versions=versions.slice(0,latest()+1);
          data.homework.draft=null;
        }
        const sent=last?source:JSON.stringify(data);
        sending=sent;
        if(sent!==current)pending(current);
        const prior=head;
        display('Syncing…');
        try{
          head=await api.commit(prior,sent,receipt);
        }catch(e){
          if(e.message==='Please sign in again.')throw e;
          // A lost response may mean the write already succeeded. Resolve
          // that exact snapshot before retrying or reporting a stale device.
          const actual=await api.snapshot();
          if(actual?.payload===sent&&actual.revision===(prior?.revision||0)+1){
            head=actual;
          }else{
            if(actual?.stamp!==prior?.stamp)blocked=true;
            throw e;
          }
        }
        sending=null;
        if(current===null)return;
        goals?.flush();
        if(dirty())pending(current);
        else sessionStorage.removeItem(pendingKey());
      }
      display('Synced with your account');
    })();
    try{await busy;}
    catch(e){
      if(e.message==='Please sign in again.'){
        expired=true;
        document.querySelector('#app').hidden=true;
        display('Session ended. Select Retry, then sign in with the same code in this tab to sync your changes.',true);
        throw e;
      }
      if(blocked)document.querySelector('#app').inert=true;
      display(blocked?'New work on another device. Reload the cloud copy before editing.':
        'Not synced yet. Keep this tab open and retry.',true);
      throw e;
    }finally{busy=null;}
  }
  function save(state){
    if(blocked||expired)return false;
    try{
      const value=encode(state);
      if(current===value)return true;
      const previous=current;
      pending(value);
      if(goals)goals.capture(previous?JSON.parse(previous):null,JSON.parse(value));
      display('Syncing…');clearTimeout(timer);
      const immediate=(state.homework?.versions?.length||0)>latest();
      timer=setTimeout(()=>drain().catch(()=>{}),immediate?0:500);
      return true;
    }catch{display('Could not save in this tab. Check browser storage.',true);return false;}
  }
  async function signOut(){
    if(ended)return;
    ended=expired=true;
    try{await api.logout('student');}
    finally{location.reload();}
  }
  async function leave(){
    if(window.WeeklyStudent?.prepareLeave()===false)return;
    if(window.G12Homework?.active&&!await window.G12Homework.prepareLeave(true))return;
    if(window.G12Homework?.hasPending?.(api.code)&&
        !window.confirm('Signing out will discard unsynced G12 answers in this tab. Sign out anyway?'))return;
    if(dirty()&&!window.confirm('This tab has unsynced changes. Sign out and discard these changes?'))return;
    if(window.PaperPack?.prepareLeave?.()===false)return;
    clearTimeout(timer);sessionStorage.removeItem(pendingKey());current=null;
    goals?.stop();
    window.WeeklyStudent?.stop();
    window.PaperPack?.stop();
    window.G12Homework?.stop?.();
    window.G12Homework?.clearPending?.(api.code);
    return signOut();
  }
  function retry(){
    if(expired){
      // The tab already holds the pending snapshot under the account code.
      // A guest or a different signed-in student cannot load it via this UI.
      clearTimeout(timer);current=null;
      return signOut();
    }
    if(blocked){
      if(!dirty()||window.confirm('Discard unsynced changes in this tab and load the latest account copy?')){
        goals?.stop();
        sessionStorage.removeItem(pendingKey());current=null;location.reload();
      }
      return;
    }
    return drain();
  }
  function mount(code,login){
    window.StudentLogin.mount({code,login,logout:leave,retry,classSite:api.classSite,
      canRemember:api.canRemember===true,remembered:api.remembered===true});
  }
  async function connected(read,signOut){
    for(;;){
      try{return await read();}
      catch(error){
        // A rejected account or an invalid profile must never be treated
        // as an intermittent connection or silently converted to a guest.
        const network=error?.code==='restore-unavailable'||
          ['TypeError','AbortError','TimeoutError','NetworkError'].includes(error?.name)||
          [408,429].includes(error?.status)||error?.status>=500;
        if(ended||!network||!window.StudentLogin.retryConnection)throw error;
        if(!await window.StudentLogin.retryConnection(signOut))throw Error('Cancelled');
      }
    }
  }
  function signOutWhileOpening(){
    // A failed restore may leave the saved credentials intact without
    // exposing the account code. Signing out is always an explicit action.
    if(!api.code)return signOut();
    if(sessionStorage.getItem(pendingKey())&&
      !window.confirm('This tab has unsynced changes. Sign out and discard these changes?'))return;
    return leave();
  }
  async function refreshVisible(){
    // Recheck a clean tab once when the student returns. Never replace an
    // edit begun during the request, or a lesson still open on this device.
    if(!refresh||checking||blocked||busy||dirty()||!api.code||document.hidden||window.G12Homework?.active)return;
    const prior=head;
    checking=true;
    try{
      let next;
      try{
        next=await api.snapshot();
        if(!next||next.revision<=(prior?.revision||0)||next.version<(prior?.version||0))return;
        next={...next,payload:encode(JSON.parse(next.payload))};
      }catch{return;} // A failed background read must never interrupt practice.
      if(blocked||busy||dirty()||!api.code||document.hidden||head!==prior||window.G12Homework?.active)return;
      const previous=current;
      head=next;current=next.payload;
      try{if(current===previous||refresh())return;}
      catch{} // Fail closed if the view could not adopt this revision.
      head=prior;current=previous;
      blocked=true;
      document.querySelector('#app').inert=true;
      display('Another device has newer progress. Retry to load it before editing.',true);
    }finally{checking=false;}
  }
  async function open(local,fresh){
    const ready=window.StudentLogin.checking?.();
    let code;
    try{
      code=await connected(()=>api.restore?api.restore('student'):api.resume(),signOutWhileOpening);
      if(code)head=await connected(()=>api.snapshot(),signOutWhileOpening);
    }finally{ready?.();}
    if(!code){
      mount('',async(code,password,remember=false)=>{
        try{
          await api.studentLogin(code,password);
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          // Only a potential local import needs an existence check now.
          // The reloaded tab always authorises its own full progress read.
          const options=sessionStorage.getItem(pendingKey())?[]:
            local.candidates().filter(o=>!api.g12||!o.state.homework);
          const [existing,reminder]=await Promise.all([
            options.length?connected(()=>api.snapshot({revisionOnly:true})):null,
            window.StudentPassword?.needed?.()
          ]);
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          await window.StudentPassword?.offer(value=>value===password,reminder);
          password=null;
          if(!document.querySelector('#profiles').open)throw Error('Cancelled');
          if(options.length&&!existing&&!sessionStorage.getItem(pendingKey())){
            const candidates=options.map(({state,id,current})=>({
              id,current,days:state.days.length,version:state.homework?.versions?.length||0,
              attempts:Object.values(state.tries).reduce((sum,n)=>sum+n,0),
              cards:Object.keys(state.cards).length,draft:!!state.homework?.draft,marks:state.marks?.length||0,
              warmups:Object.keys(state.warmupMisses||{}).length,
              labs:Object.keys(state.labs||{}).length,
              topics:Object.keys(state.topicRounds||{}).length,
              examples:Object.values(state.g12Recall||{}).reduce((sum,rows)=>sum+rows.length,0)+
                Object.keys(state.networkChecks||{}).length,
              studioCreated:state.studio?.mine?.length||0,studioPlayed:state.studio?.plays?.length||0,
              cases:Object.values(state.reasoning||{}).reduce((sum,rows)=>sum+Object.keys(rows).length,0),
              unfinished:Object.keys(state.reasoningPending||{}).length
            }));
            const id=await window.ProfileImport.choose({code,candidates});
            const chosen=id&&options.find(o=>o.id===id);
            if(id&&!chosen)throw Error('Cancelled');
            if(chosen&&!chosen.unchanged())throw Error('Profile changed. Sign in again.');
            // Only a confirmed selection crosses the boundary. If another
            // device wins the first write, the transaction refuses to replace it.
            // Visiting from a new browser alone must not close the import
            // opportunity on the device where the student actually practised.
            const start=chosen?chosen.state:fresh();
            pending(encode(api.g12?{...start,chapter:3}:start));
          }
          const keep=remember===true&&api.canRemember===true;
          const saved=await api.persist(keep);
          if(keep&&saved===false)window.alert?.('This browser could only keep you signed in for this tab.');
          location.reload();
        }catch(e){
          if(api.code)await api.logout();
          if(e.message==='Cancelled')throw Error('Sign-in cancelled. No local progress was copied.');
          throw Error(e.message.startsWith('Check your code')?e.message:'Unable to open your account. Check your connection and try again.');
        }
      });
      return local;
    }
    const copy=JSON.parse(sessionStorage.getItem(pendingKey()));
    const same=copy?.revision===(head?.revision||0);
    if(copy?.payload!==undefined&&(copy.payload!==head?.payload||(same&&copy.sent!==undefined))){
      current=copy.payload;
      const acknowledged=head&&copy.revision+1===head.revision&&copy.sent===head.payload;
      blocked=!same&&!acknowledged;
      if(same&&copy.sent!==undefined)sending=encode(JSON.parse(copy.sent));
      if(acknowledged)pending(current);
    }else{
      sessionStorage.removeItem(pendingKey());
      current=head?.payload??null;
    }
    if(current!==null){
      const safe=encode(JSON.parse(current));
      if(head?.payload===current)head.payload=safe;
      current=safe;
    }
    mount(code);
    goals=window.GoalSync?.start(api,pendingKey()+':goals',()=>head?JSON.parse(head.payload):null);
    if(!dirty()){
      display('Synced with your account');
      goals?.flush();
    }
    else if(blocked){
      document.querySelector('#app').inert=true;
      display('Another device has newer progress. Reload the cloud copy before editing.',true);
    }
    else drain().catch(()=>{});
    window.addEventListener('online',()=>{if(dirty())drain().catch(()=>{});else goals?.flush();});
    window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=true;}});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&dirty())drain().catch(()=>{});
      else if(!document.hidden)refreshVisible();
    });
    return {id:code,cloud:true,save,read:()=>current,peek:()=>current,stale:()=>false,
      alert:local.alert,received:latest,flush:drain,onRefresh:fn=>{refresh=fn;}};
  }
  return {open};
})();
;
'use strict';

// The weekly text assignments share one schema. The two Week 1 assessments
// retain their original clients, grading rules, access lists and receipts.
window.Weekly=(()=>{
  const policies=Object.freeze({
    independent:'Work independently. Do not use AI.',
    hints:'AI may explain a concept or help debug. Write the answer yourself.',
    disclose:'AI help is allowed. Report how you used it for each answer.'
  });
  const uses=Object.freeze({none:'No AI used',hint:'Explanation or hints',debug:'Debugging',
    generated:'AI wrote part or all of the answer',other:'Other AI help'});
  const outcomes=Object.freeze({unchecked:'Not checked',shown:'Demonstrated',support:'Needs practice'});
  const focuses=Object.freeze({
    g11:Object.freeze({kib1:'Bytes to KiB',bits1:'Bits to bytes',pixels1:'Pixels and colour depth',fifo1:'FIFO operations',
      signed1:'Two’s complement',transfer1:'Transmission time',loop1:'FOR loop trace',stack1:'Stack operations'}),
    g12:Object.freeze({keep1:'Keep state on rejection',limits1:'Inclusive limits',objects1:'Separate object state',add1:'Accumulate updates',
      override1:'Method overriding',recur1:'Recursive calls',search1:'Binary search',links1:'Linked list traversal'})
  });
  const focusOK=(course,key)=>typeof key==='string'&&Object.hasOwn(focuses,course)&&Object.hasOwn(focuses[course],key);
  const stages=Object.freeze({now:0,day2:2,day7:7});
  const titleOf=s=>'Week '+s.week+' · '+s.title;
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',
    year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const date=t=>clock.format(new Date(t));
  const day=t=>new Date(Date.parse(t)+28800000).toISOString().slice(0,10);
  const receipt=(s,v)=>(v.automatic?'Auto-submitted · ':'')+'V'+v.version+' received · '+date(v.received)+' Shanghai'+
    (s.due&&day(v.received)>s.due?' · Late':'');
  const key=s=>s.year+'-w'+s.week;
  const validDate=s=>s===''||typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&
    Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const text=(s,n,blank=false)=>typeof s==='string'&&s.length<=n&&(blank||!!s.trim())&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
  const each=(s,rows,test)=>Array.isArray(rows)&&rows.length===s.questions.length&&Array.from(rows).every(test);
  const header=s=>s&&Number.isInteger(s.year)&&s.year>=2025&&s.year<2100&&Number.isInteger(s.week)&&s.week>=2&&
    s.week<=53&&text(s.title,90)&&validDate(s.due)&&typeof s.open==='boolean';
  const valid=s=>header(s)&&
    typeof s.policy==='string'&&Object.hasOwn(policies,s.policy)&&Array.isArray(s.questions)&&
    s.questions.length>=1&&s.questions.length<=8&&Array.from(s.questions).every(q=>text(q,1800))&&
    each(s,s.maxima,m=>Number.isInteger(m)&&m>=1&&m<=100);
  const validPrompts=(s,p)=>each(s,p,card=>card===''||text(card,1800)&&
    card.split('\n').length===3&&card.split('\n').every(t=>t.split('|')[0].trim()))&&p.some(Boolean);
  const answers=(s,a,blank=false)=>each(s,a,x=>text(x,4000,blank));
  const help=(s,h)=>each(s,h,x=>typeof x==='string'&&Object.hasOwn(uses,x));
  const feedback=(s,f)=>f&&each(s,f.marks,(n,i)=>Number.isInteger(n)&&n>=0&&n<=s.maxima[i])&&text(f.comment,900,true);
  const check=(s,c)=>c&&typeof c.stage==='string'&&Object.hasOwn(stages,c.stage)&&
    typeof c.outcome==='string'&&Object.hasOwn(outcomes,c.outcome)&&
    Number.isInteger(c.question)&&c.question>=0&&c.question<s.questions.length&&
    (!Object.hasOwn(c,'variant')||c.stage!=='now'&&focusOK(s.course,c.variant))&&
    (!Object.hasOwn(c,'focus')||c.outcome==='support'&&c.stage!=='day7'&&focusOK(s.course,c.focus));
  const delayed=stage=>stage==='day2'||stage==='day7';
  const validTask=t=>t&&typeof t.sheet==='string'&&/^20\d\d-w(?:[2-9]|[1-4]\d|5[0-3])$/.test(t.sheet)&&
    Number.isInteger(t.version)&&t.version>=1&&t.version<=10&&delayed(t.stage)&&
    Number.isInteger(t.question)&&t.question>=0&&t.question<8&&text(t.prompt,1800)&&!t.prompt.includes('|');
  const validReply=r=>r&&typeof r.stuck==='boolean'&&text(r.answer,600,r.stuck)&&text(r.working,1200)&&
    typeof r.help==='string'&&Object.hasOwn(uses,r.help);
  const validSolution=x=>text(x,1800);
  const taskTitle=t=>'Day '+stages[t.stage]+' · V'+t.version+' · Q'+(t.question+1);
  const dueAt=(v,stage)=>Date.parse(v.received)+stages[stage]*86400000;
  const total=s=>s.maxima.reduce((a,b)=>a+b,0);
  const score=(s,f)=>f.marks.reduce((a,b)=>a+b,0)+' / '+total(s);
  const byWeek=(a,b)=>b.year-a.year||b.week-a.week;

  function add(host,tag,cls='',label=''){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!=='')node.textContent=String(label);
    if(tag==='p' && /^wk-(text|project-prompt)\b/.test(cls))
      window.ExamLayout?.written(node);
    host.append(node);return node;
  }
  function action(host,label,run,primary=false){
    const b=add(host,'button',primary?'wk-primary':'',label);
    b.type='button';b.onclick=run;return b;
  }
  function field(host,label,tag,value='',max=0){
    const wrap=add(host,'label','wk-field');
    add(wrap,'span','',label);
    const node=add(wrap,tag);
    node.value=value;
    if(max)node.maxLength=max;
    return node;
  }
  function select(host,label,options,value){
    const box=field(host,label,'select');
    for(const [k,v] of Object.entries(options))add(box,'option','',v).value=k;
    box.value=value;return box;
  }
  function status(host){
    const p=add(host,'p','wk-status');
    p.setAttribute('role','status');
    return (message,error=false)=>{p.className=error?'wk-status wk-error':'wk-status';p.textContent=message;};
  }
  function report(e){
    if(e?.code==='conflict')return 'Another copy was saved or collection closed. Keep your text and reopen to compare.';
    if(e?.status===403)return 'Access unavailable. Check the class and whether submissions are open.';
    if(e?.code==='invalid')return 'Check all fields and try again.';
    return 'Update unconfirmed. Check your connection and reopen to verify.';
  }
  // Classify only the public prompt, never the teacher's private notes.
  function answerKind(prompt){
    const q=prompt.trim();
    if(/^\[(文字|text)\]/i.test(q))return {kind:'text'};
    if(/^\[(伪代码|pseudocode)\]/i.test(q))return {kind:'code'};
    const pairs=q.split('\n').filter(s=>s.includes('|')).map(s=>s.trim().split(/\s*\|\s*/));
    if(/\b(match|connect|link)\b|连线|配对/i.test(q)&&pairs.length>1&&pairs.length<=12&&
      pairs.every(row=>row.length===2&&row.every(Boolean)))return {kind:'match',pairs};
    const pieces=q.split(/_{3,}/);
    if(pieces.length>1&&pieces.length<=33)return {kind:'fill',pieces};
    if(/\b(?:write|give|state|show|predict)\s+(?:down\s+)?(?:the\s+)?(?:output|result|trace table)\b|写出.{0,16}输出结果/i.test(q))return {kind:'text'};
    if(/pseudo[\s-]?code|伪代码/i.test(q)&&
      (!/\b(trace|explain|predict|describe|state|identify|read|output of)\b|解释|跟踪|追踪|输出结果/i.test(q)||
        /\b(write|design|develop|complete|create|rewrite|produce)\b[^.?!\n]{0,100}pseudo[\s-]?code|(?:写|设计|编制|补全).{0,20}伪代码/i.test(q)))
      return {kind:'code'};
    return {kind:'text'};
  }
  return Object.freeze({answerKind,policies,uses,outcomes,focuses,focusOK,stages,titleOf,date,day,receipt,key,header,valid,validPrompts,
    answers,help,feedback,check,delayed,validTask,validReply,validSolution,taskTitle,dueAt,total,score,byWeek,add,action,field,select,status,report});
})();
;
'use strict';

// Worked examples for private practice and the classroom. No student or
// assignment data is used. Keep the delayed assessment recipes separate.
window.WeeklyExamples=(()=>{
  function step(question,value,unit,method,hint,zh,traps=[]){
    return {question,value,unit,method,hint,zh,traps};
  }
  function fileSize(n,solo,board){
    const count=board?(solo?5:4):(solo?3:2),each=1024*((solo?7:2)+n%5),total=count*each;
    return {prompt:'A folder contains '+count+' files. Each file contains '+each+' bytes.',steps:[
      step('How many bytes are in the folder?',total,'bytes',count+' × '+each+' = '+total+' bytes.',
        'Count every file before changing the unit.','每个文件大小相同，先求所有文件的总字节数。'),
      step('What is the total size of the files in KiB?',total/1024,'KiB',total+' ÷ 1024 = '+total/1024+' KiB.',
        'One KiB contains 1024 bytes. How many groups of 1024 are there?','1 KiB 等于 1024 字节。总共能分成几组？',
        [[each/1024,'That is one file. Include all '+count+' files.'],[total/1000,'Check the divisor. One KiB is 1024 bytes.']])
    ]};
  }
  function bitmap(n,solo,convert,board){
    const count=solo?2:1,w=8*((board?(solo?8:6):(solo?4:2))+n%2),h=5+n%10,d=[2,4,6][n%3];
    const pixels=count*w*h,bits=pixels*d,unit=convert?'bytes':'bits';
    const prompt=(solo?'Two identical icons are stored. Each icon is ':'A bitmap is ')+w+' pixels wide and '+h+
      ' pixels high. Each pixel uses '+d+' bits. Ignore metadata, padding and compression.';
    const steps=[
      step('How many pixels are there in total?',pixels,'pixels',(solo?'2 × ':'')+w+' × '+h+' = '+pixels+' pixels.',
        'Count the pixels in one row, then the rows in each image.','先求一张图的像素数，再看一共有几张图。'),
      step('How many bits are needed for all the pixels?',bits,'bits',pixels+' × '+d+' = '+bits+' bits.',
        'The colour depth tells you how many bits each pixel needs.','每个像素所需的位数就是色深。像素数要乘以色深。',
        [[pixels,'That is the pixel count. How many bits does each pixel need?'],[bits/8,'You gave a byte count. This step asks for bits.']])
    ];
    if(convert)steps.push(step('How many bytes are needed for all the pixels?',bits/8,'bytes',
      bits+' ÷ 8 = '+bits/8+' bytes.','Group the bits into bytes. Each byte holds 8 bits.','8 位组成 1 字节。先求总位数，再换成字节。',
      [[bits,'That is the number of bits. How many groups of 8 bits are there?'],
        [pixels/8,'Check the colour depth before dividing by 8.']]));
    if(solo){
      const last=steps.at(-1);
      last.question='Calculate the total size of the pixel data for both icons in '+unit+'.';
      last.traps.push([last.value/2,'Check that you counted both icons and used the colour depth.']);
    }
    return {prompt,steps};
  }
  function queue(n,solo,board){
    const names='ABCDEFGHJKLMNPQRSTUVWXYZ'.split('');
    const [a,b,c,d,e]=names.concat(names).slice(n%names.length,n%names.length+5);
    const initial=[a,b,c],waiting=[...initial];
    const events=board?(solo?[null,d,e,null]:[null,d,e]):(solo?[null,d,null,e]:[d,null,e]);
    const steps=events.map((x,i)=>{
      if(x)waiting.push(x);else waiting.shift();
      const list=waiting.join(', ');
      return step('Give the queue from front to rear after operation '+(i+1)+'.',list,'',
        (x?'Add '+x+' at the rear.':'Remove the front item.')+' Queue now '+list+'.',
        'Keep the order of the remaining items. Add at the rear and remove from the front.',
        '从队首取出，在队尾加入。剩下的元素保持原顺序。');
    });
    if(solo)steps.at(-1).question='Give the final queue from front to rear.';
    return {prompt:'The queue is '+initial.join(', ')+' from front to rear.\n'+
      events.map((x,i)=>(i+1)+'. '+(x?'Add '+x:'Remove one item')).join('\n'),steps};
  }
  function log(n,solo,limits,board){
    const max=(board?(solo?52:42):(solo?21:12))+n%8,start=(board?10:3)+n%5;
    const inside=limits?(n%2?0:max):start+2,invalid=n%2?max+1:-1;
    const calls=solo?(limits?[invalid,inside]:[inside,invalid]):[limits?inside:invalid];
    const steps=[];
    let saved=start;
    for(const x of calls){
      const ok=x>=0&&x<=max,word=ok?'True':'False';
      const reason=ok?x+' is in the allowed range.':x+' is outside the allowed range.';
      const previous=saved;
      if(ok)saved=x;
      steps.push(step('What does set_page('+x+') return?',word,'',reason+' Return '+word+'.',
        'The limits 0 and '+max+' are both included.','判断输入是否在允许范围内。两个端点都算有效。'));
      steps.push(step('Where is the bookmark after this call?',saved,'',ok?'Save page '+x+'.':
        'The request failed. The bookmark stays at '+previous+'.','Only a valid request changes the bookmark.',
        '只有输入有效时才更新书签。输入无效时，保留上一次有效的页码。',
        ok?[]:[[x,'The page was rejected. Which page was saved before the call?']]));
    }
    const prompt='The bookmark is at page '+start+'. set_page(p) accepts integers from 0 to '+max+
      ' inclusive. It saves a valid page and returns True. Otherwise it returns False and keeps the bookmark.\n'+
      calls.map(x=>'set_page('+x+')').join('\n');
    if(solo){
      const last=steps.at(-1),word=steps.at(-2).value;
      last.value=word+', '+saved;
      last.question='Give the return value of the last call and the final bookmark, separated by a comma.';
      last.traps=limits?[]:[['False, '+invalid,'False means the new page was rejected. Trace the previous call.'],
        ['False, '+start,'Did the first call change the bookmark?']];
    }
    return {prompt,steps};
  }
  function counters(n,solo,separate,board){
    const a=(board?(solo?18:13):(solo?8:2))+n%4,b=3+n%6,c=2+n%5;
    const calls=separate?(solo?[['B',a],['A',b],['B',c]]:[['A',a],['B',b],['A',c]]):
      [['A',a],['A',b],...(solo?[['A',c]]:[])];
    const values={A:0,B:0};
    const steps=calls.map(([obj,k],index)=>{
      const old=values[obj];values[obj]+=k;
      const result=separate?values.A+', '+values.B:values.A;
      const question=separate?'Give A and B in that order, separated by a comma':'Give the value of A';
      return step(question+' after '+(solo?'all calls':'call '+(index+1))+'.',result,'',
        obj+' becomes '+old+' + '+k+' = '+values[obj]+'.'+(separate?' The other object stays the same.':''),
        separate?'Only the object before the dot changes.':'Add the input to the previous value.',
        separate?'只更新点号左边的对象，另一个对象保持原值。':'把传入的数加到原值上。',
        !separate&&old?[[k,'That is the last input. Include the old value.']]:[]);
    });
    return {prompt:(separate?'A and B are separate counters. Both start at 0.':'Counter A starts at 0.')+
      ' The method add(n) increases the value of that counter by n.\n'+calls.map(([obj,k])=>obj+'.add('+k+')').join('\n'),steps};
  }
  // A room, a private practice session and the two independent attempts
  // use different inputs. These worked examples need no teacher records.
  function signed(n,solo,board){
    const low=(board?(solo?75:65):(solo?50:40))+n%10;
    const bits=(128+low).toString(2);
    const parts=Array.from(bits.slice(1)).flatMap((bit,i)=>bit==='1'?[2**(6-i)]:[]);
    return {prompt:'The 8-bit two’s complement number is '+bits+'.',steps:[
      step('What is the weight of the leftmost bit?',-128,'','The leftmost bit has weight −128.',
        'Use a negative weight for the first bit.','最高位的权值是负数。8 位补码的最高位对应负的 2 的 7 次方。'),
      step('What is the sum of the other seven bit values?',low,'',parts.join(' + ')+' = '+low+'.',
        'Work from right to left. Start with 1, 2, 4, 8.','从最右边开始，权值依次是 1、2、4、8……只把值为 1 的位算进去。'),
      step('Give the denary value of the whole number.',low-128,'','−128 + '+low+' = '+(low-128)+'.',
        'Add the signed weight of the first bit to the other seven values.','将最高位的负权值与后七位的值相加。',
        [[128+low,'That is the unsigned value. Check the sign of the first weight.'],[-low,'The first bit has its own negative weight.']])
    ]};
  }
  function transfer(n,solo,board){
    const count=board?(solo?5:4):(solo?2:1),rate=80*(2+n%6),bytes=(3+n%7)*rate/8;
    const bits=count*bytes*8,time=bits/rate;
    return {prompt:(count===1?'Send one file of '+bytes+' bytes.':'Send '+count+' files of '+bytes+' bytes each.')+
      ' The rate is '+rate+' bits per second. Ignore overheads.',steps:[
      step('How many bits are sent in total?',bits,'bits',count+' × '+bytes+' × 8 = '+bits+' bits.',
        'Count all the bytes. Each byte has 8 bits.','先求总字节数，再乘 8 换成位数。'),
      step('How long does the whole transfer take in seconds?',time,'seconds',bits+' ÷ '+rate+' = '+time+' seconds.',
        'Divide the total bits by the number of bits sent each second.','用总位数除以每秒能传输的位数。',
        [[bits/8/rate,'The rate uses bits per second. Convert the file size to bits first.']])
    ]};
  }
  function loop(n,solo,board){
    const first=solo?2:1,initial=(board?6:1)+n%5;
    const a=Array.from({length:6},(_,i)=>1+(n+i*5)%12);
    const indices=[first,first+2,first+4],values=indices.map(i=>a[i-1]);
    const result=values.reduce((x,y)=>x+y,initial);
    const prompt='A[1] to A[6] contain '+a.join(', ')+' in order.\nTotal ← '+initial+
      '\nFOR i ← '+first+' TO '+indices[2]+' STEP 2\n    Total ← Total + A[i]\nNEXT i';
    return {prompt,steps:[
      step('List the indices visited, in order.',indices.join(', '),'','Start at '+first+' and add 2 each time. Visit '+indices.join(', ')+'.',
        'Include the end index if the step lands on it.','步长是 2。若正好到达终点，终点也要执行。'),
      step('List the array values used, in order.',values.join(', '),'',indices.map((i,j)=>'A['+i+'] = '+values[j]).join(', ')+'.',
        'The first value is at index 1.','数组从下标 1 开始。用每个下标找对应的值。'),
      step('Give the final value of Total.',result,'',[initial,...values].join(' + ')+' = '+result+'.',
        'Start with the initial Total and add the selected elements.','保留循环开始前的 Total，再依次加上选中的数组元素。',
        [[result-initial,'Check the initial value of Total.'],[result-values.at(-1),'Check the last iteration.']])
    ]};
  }
  function stack(n,solo,board){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
    const [a,b,c,d,e]=(letters+letters).slice(n%letters.length,n%letters.length+5);
    const ops=board?(solo?[null,d,null,e,null]:[d,null,null]):(solo?[d,null,null,e,null]:[null,d,null]);
    const contents=[a,b,c],removed=[];
    const steps=[];
    ops.forEach((x,i)=>{
      if(x){contents.push(x);return;}
      const value=contents.pop();removed.push(value);
      steps.push(step('What does POP return at operation '+(i+1)+'?',value,'',
        'POP returns '+value+'. The new top is '+contents.at(-1)+'.',
        'Remove the item at the top. PUSH puts a new item there.','PUSH 把新元素放到栈顶，POP 取出当前栈顶。'));
    });
    steps.push(step('List all values returned by POP, in order.',removed.join(', '),'',
      'The removed values are '+removed.join(', ')+'.','Read only the POP results in time order.','按发生顺序记录每次 POP 的返回值。'));
    return {prompt:'The stack contains '+[a,b,c].join(', ')+' from bottom to top.\n'+
      ops.map((x,i)=>(i+1)+'. '+(x?'PUSH('+x+')':'POP')).join('\n'),steps};
  }
  function override(n,solo,board){
    const x=(board?11:2)+n%8,k=2+n%3,m=2+n%4;
    const base=x*k,result=solo?base*m:base+m,op=solo?'×':'+';
    return {prompt:'Player.points(n) returns n × '+k+'. Star inherits from Player and overrides points(n). '+
      'It returns super().points(n) '+op+' '+m+'. p is a Star object. The call is p.points('+x+').',steps:[
      step('Which class supplies the method called first?', 'Star','','p is a Star, so its override runs first.',
        'Find the class used to create p.','先看 p 属于哪个类。子类重写了这个方法。'),
      step('What value does super().points('+x+') return?',base,'','Player.points returns '+x+' × '+k+' = '+base+'.',
        'Use the calculation in Player.','super() 调用父类的方法。先算父类的返回值。'),
      step('What does p.points('+x+') return?',result,'','Star.points returns '+base+' '+op+' '+m+' = '+result+'.',
        'Finish the calculation in Star after the parent method returns.','父类方法返回后，子类还要继续计算。',
        [[base,'That is the value from Player. Complete the calculation in Star.']])
    ]};
  }
  function recursive(n,solo,board){
    const base=(board?11:2)+n%8,top=solo?4:3,k=1+n%2;
    let total=base;
    const steps=[step('What does R(0) return?',base,'','The base case returns '+base+'.',
      'Find the call that makes no further calls.','先找不再调用自身的那一项。')];
    for(let i=1;i<=top;i++){
      const previous=total;total+=i*k;
      steps.push(step('What does R('+i+') return?',total,'','R('+i+') = '+i*k+' + '+previous+' = '+total+'.',
        'Use the returned value of R('+(i-1)+') in this call.','先得到上一层的返回值，再加上本层的数值。',
        [[total-base,'Include the value returned by the base case.']]));
    }
    return {prompt:'R(0) returns '+base+'. For positive integers n, R(n) returns '+(k===1?'n':'2 × n')+' + R(n − 1). Trace R('+top+').',steps};
  }
  function search(n,solo,board){
    const start=solo?1:0,base=(board?61:11)+n%9;
    const a=Array.from({length:solo?8:7},(_,i)=>base+i*(2+n%4));
    const target=a[(solo?[0,2,4,7]:[0,2,4,6])[n%4]],path=[],read=[],steps=[];
    let low=start,high=start+a.length-1;
    while(low<=high){
      const mid=Math.floor((low+high)/2),value=a[mid-start];
      path.push(mid);read.push(value);
      const update=value===target?'Match.':value<target?'Set low to '+(mid+1)+'.':'Set high to '+(mid-1)+'.';
      steps.push(step('Which index is tested on comparison '+path.length+'?',mid,'',
        '('+low+' + '+high+') DIV 2 = '+mid+'. A['+mid+'] = '+value+'. '+update,
        'Use the current low and high indices. Discard the previous mid after a miss.','用当前区间的两个下标求中点。若没有命中，下一轮排除刚检查的中点。'));
      if(value===target)break;
      if(value<target)low=mid+1;else high=mid-1;
    }
    steps.push(step('List all indices tested in order, including the match.',path.join(', '),'',
      'Test indices '+path.join(', ')+'.','Write the index of each comparison.','每次比较都写下对应的下标，包括命中的那次。',
      [[read.join(', '),'These are the values. Give their indices instead.']]));
    return {prompt:'A['+start+'] to A['+(start+a.length-1)+'] contain '+a.join(', ')+' in order.\nSearch the whole array for '+target+
      ' using binary search. Use mid = (low + high) DIV 2.',steps};
  }
  function links(n,solo,board){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
    const path=board?(solo?[3,0,2,1]:[1,2,0]):(solo?[2,0,3,1]:[2,1,0]);
    const data=(letters+letters).slice(n%letters.length,n%letters.length+path.length).split('');
    const next=data.map((_,i)=>path[path.indexOf(i)+1]??-1);
    const result=path.map(i=>data[i]).join(', ');
    const steps=path.map((i,j)=>step('Which index is visited on step '+(j+1)+'?',i,'',
      'Data['+i+'] = '+data[i]+'. Next['+i+'] = '+next[i]+'.'+(next[i]===-1?' Stop.':''),
      j?'Read Next at the previous index.':'Start at the given index.',
      j?'读上一个结点的 Next 字段，找到下一个下标。':'从题目给出的起始下标开始。'));
    steps.push(step('List the data values visited in order.',result,'','The values are '+result+'.',
      'Read Data at each visited index. Stop before using −1 as an index.','按访问顺序读取 Data。遇到 −1 就停止。',
      [[data.join(', '),'That is array order. Follow the links.'],[path.join(', '),'Those are indices. Look up Data for each one.']]));
    return {prompt:'Indices run from 0 to '+(data.length-1)+'. In index order, Data = ['+data.join(', ')+'] and Next = ['+
      next.join(', ')+']. Start at index '+path[0]+'. Stop at −1.',steps};
  }
  const extra={signed1:signed,transfer1:transfer,loop1:loop,stack1:stack,override1:override,recur1:recursive,
    search1:search,links1:links};

  function lesson(key,n,solo=false,board=false){
    if(Object.hasOwn(extra,key))return extra[key](n,solo,board);
    switch(key){
      case 'kib1':return fileSize(n,solo,board);
      case 'pixels1':case 'bits1':return bitmap(n,solo,key==='bits1',board);
      case 'fifo1':return queue(n,solo,board);
      case 'keep1':case 'limits1':return log(n,solo,key==='limits1',board);
      case 'objects1':case 'add1':return counters(n,solo,key==='objects1',board);
      default:throw Error('Unknown practice topic');
    }
  }

  return Object.freeze({lesson});
})();
;
'use strict';

// Practice begins only on the student's released receipt. The practice
// examples are separate from the teacher's assessment bank. No account,
// submission, student answer or class record is needed to run a lesson.
window.WeeklyPractice=(()=>{
  const W=window.Weekly,{add,action,field,status}=W;
  const {lesson}=window.WeeklyExamples;

  // Only a number with the expected unit or a short ordered trace is
  // accepted. Never evaluate expressions or execute submitted code.
  function check(part,raw){
    const text=raw.trim().replaceAll('，',',').replace(/^−/,'-');
    let value;
    if(typeof part.value==='number'){
      const parsed=text.match(/^(-?(?:\d+|\d{1,3}(?:,\d{3})+))(?:\.(\d{1,6}))?\s*([a-zA-Z]+)?$/);
      if(!parsed)return {message:'Enter a number. Put your calculation on paper.'};
      const unit=parsed[3];
      const normal=u=>u.toLowerCase().replace(/^(bit|byte|pixel|second)s$/,'$1');
      if(unit&&normal(unit)!==normal(part.unit)&&!(part.unit==='seconds'&&unit==='s'))
        return {message:part.unit?'Check the unit. Give your answer in '+part.unit+'.':'Enter the number only.'};
      value=Number(parsed[1].replaceAll(',','')+'.'+(parsed[2]||'0'));
    }else{
      const cleaned=text.replace(/^\(([^()]*)\)$/,'$1').trim();
      value=cleaned.split(/\s*,\s*|\s+/).join(', ').toLowerCase();
    }
    const matches=x=>value===(typeof x==='string'?x.toLowerCase():x);
    if(matches(part.value))return {ok:true};
    const traps=part.traps.filter(([x])=>matches(x));
    return {message:traps.length===1?traps[0][1]:part.hint};
  }

  function mount(panel,course,key,back,returnLabel='‹ Worked answer'){
    if(!W.focusOK(course,key))return;
    const tutor=add(panel,'section','wk-tutor');
    const top=add(tutor,'div','wk-bar');
    action(top,returnLabel,back);
    add(top,'span','wk-kicker',course.toUpperCase()+' · PRIVATE PRACTICE');
    add(tutor,'h1','',W.focuses[course][key]);
    add(tutor,'p','wk-sub','These answers stay on this page. They do not change your homework mark.');
    const area=add(tutor,'div','wk-box');
    let n=Math.floor(Math.random()*120);
    function begin(solo){
      const task=lesson(key,n++,solo),steps=task.steps;
      const history=[];
      function display(i){
        area.replaceChildren();
        const part=steps[i];
        add(area,'span','wk-kicker',solo?'TRY A FRESH QUESTION':'STEP '+(i+1)+' OF '+steps.length);
        if(!solo){
          const track=add(area,'div','wk-track');
          track.setAttribute('aria-hidden','true');
          steps.forEach((_,j)=>add(track,'span',j<i?'done':i===j?'current':''));
        }
        add(area,'p','wk-text wk-stem',task.prompt);
        if(history.length){
          const done=add(area,'div','wk-history');
          for(const line of history)add(done,'p','wk-sub',line);
        }
        const input=field(area,part.question,'input','',80);
        input.autocomplete='off';input.spellcheck=false;
        if(typeof part.value==='number'&&part.value>=0)input.inputMode='numeric';
        if(part.unit)input.placeholder='Answer in '+part.unit;
        const message=status(area),tips=add(area,'div'),bar=add(area,'div','wk-buttons');
        let finished=false,helped=false,tries=0;
        function reveal(){
          if(finished||helped)return;
          helped=true;
          action(bar,solo?'Show method':'Show this step',()=>finish(false));
        }
        function finish(correct){
          if(finished)return;
          finished=true;input.disabled=true;tips.replaceChildren();bar.replaceChildren();
          const mark=add(tips,'section',correct?'wk-notice':'wk-guide');
          if(solo){
            message(correct?(tries===1?'Correct on your first try.':'You corrected your answer.'):'Review the method, then try a new question.');
            for(const line of steps)add(mark,'p','',line.method);
            add(mark,'strong','','Answer · '+part.value+(part.unit?' '+part.unit:''));
            action(bar,'Try another question',()=>begin(true),true).focus();
            action(bar,'Practise step by step',()=>begin(false));
          }else{
            message(correct?'Correct.':'Use this step in the next calculation or trace.');
            add(mark,'strong','',part.method);
            history.push(part.method);
            const last=i===steps.length-1;
            action(bar,last?'Try a fresh question →':'Next step',()=>last?begin(true):display(i+1),true).focus();
          }
        }
        function submit(){
          if(finished)return;
          if(!input.value.trim()){message('Enter an answer first.',true);input.focus();return;}
          tries++;
          const result=check(part,input.value);
          if(result.ok){finish(true);return;}
          message(result.message,true);reveal();input.focus();
        }
        action(bar,solo?'Check answer':'Check step',submit,true);
        if(!solo)action(bar,'I need a hint',()=>{if(!finished){message(part.hint);reveal();input.focus();}});
        else action(bar,'Practise step by step',()=>begin(false));
        input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit();}};
        if(!solo){
          const zh=action(bar,'Hint in Chinese',()=>{message(part.zh);reveal();input.focus();});
          zh.lang='zh-CN';
        }
        input.focus();
      }
      display(solo?steps.length-1:0);
    }
    begin(false);tutor.scrollIntoView({block:'start'});
  }
  return Object.freeze({mount,lesson,check});
})();
;
'use strict';

// A task is identified by the entire published question and the class.
// Keep these prompts stable. Code and tests come only from local assets,
// never from text entered by a teacher or from a previous submission.
window.WeeklyPython=(()=>{
  const tasks=[],byText=new Map();
  const test=(name,code,hint)=>Object.freeze({name,code,hint});
  function register(task){
    if(byText.has(task.prompt)||tasks.some(t=>t.id===task.id))throw Error('Duplicate Python task');
    const entry=Object.freeze(task);
    tasks.push(entry);byText.set(entry.prompt,entry);
  }
  function match(course,text){return course==='g12'?byText.get(text):undefined;}
  function unfinished(task,text){
    const body=s=>s.replace(/#.*/g,'').replace(/\s+/g,'');
    return !body(text)||body(text)===body(task.starter);
  }

  // These two questions already exist in Week 2. Accommodate a standalone
  // method as well as a complete class, without changing the saved source.
  const log='A ReadingLog stores the total pages in self.pages and the current bookmark in self.page. Write set_page(self, page). For an integer from 0 to self.pages inclusive, save it and return True. Otherwise return False and keep the old bookmark.';
  const counters='A Counter starts at 0. Its add(self, n) method adds n to this object only. Write the Python class. Then create two counters, call add(3) on the first and print both values.';
  register({
    id:'bookmark',title:'Update a bookmark',prompt:log,
    starter:'def set_page(self, page):\n    # Check the page before changing self.page.\n    pass\n',
    example:'log = ReadingLog(20)\nlog.set_page(8)   # True\nlog.set_page(21)  # False\nprint(log.page)   # 8',
    note:'Write the method alone, or submit the class with ReadingLog(pages). Checks provide an object for a standalone method.',
    zh:'先看页码在不在允许范围内。拒绝时，书签应该停在哪一页？',
    tests:[
      test('Save a valid page','log = ReadingLog(25)\nassert log.set_page(12) is True\nassert log.page == 12','Store the new page on this object and return a Boolean.'),
      test('Accept the last page','log = ReadingLog(19)\nassert log.set_page(19) is True\nassert log.page == 19','The last page is valid.'),
      test('Move back to zero','log = ReadingLog(30)\nlog.set_page(13)\nassert log.set_page(0) is True\nassert log.page == 0','Include the lower endpoint.'),
      test('Reject a negative page','log = ReadingLog(15)\nlog.set_page(7)\nassert log.set_page(-1) is False\nassert log.page == 7','Compare the saved page before and after the rejected call.'),
      test('Keep the last valid page','log = ReadingLog(28)\nlog.set_page(4)\nlog.set_page(9)\nassert log.set_page(29) is False\nassert log.page == 9','Return False without changing the previous bookmark.')
    ]
  });
  register({
    id:'counter',title:'Keep two counters separate',prompt:counters,
    starter:'class Counter:\n    def __init__(self):\n        pass\n\n    def add(self, n):\n        pass\n\n# Create two objects, update the first and print both values.\n',
    example:'a = Counter()\nb = Counter()\na.add(3)\nprint(a.value, b.value)  # 3 0',
    note:'The optional class checks read self.value. If you used another field, use Run code and compare the printed values yourself. Check the printout separately.',
    zh:'分别画出两个对象的值。看调用时点号左边是哪一个对象，另一个对象要不要改？',
    tests:[
      test('Initial value','a = Counter()\nassert a.value == 0','Initialise self.value for every new counter.'),
      test('One update','a = Counter()\na.add(6)\nassert a.value == 6','Store the result on the object.'),
      test('Several updates','a = Counter()\na.add(2)\na.add(5)\nassert a.value == 7','Include the old value in the calculation.'),
      test('Independent counters','a = Counter()\nb = Counter()\na.add(3)\nassert (a.value, b.value) == (3, 0)','Only the first object received the call.'),
      test('A new counter','a = Counter()\na.add(9)\nb = Counter()\nb.add(4)\nassert (a.value, b.value) == (9, 4)','Creating another counter must preserve the first one.')
    ]
  });
  function checks(task,source){
    const prefix=task.id==='bookmark'&&/^def\s+set_page\s*\(/m.test(source)?
      'class ReadingLog:\n    def __init__(self, pages):\n        self.pages = pages\n        self.page = 0\n    set_page = set_page\n':'';
    return task.tests.map(t=>prefix+t.code);
  }

  const zh={
    constructor:'每本书都要保留自己的书名和年份。检查构造方法里是否把参数保存到了这个对象上。',
    setter:'先判断两个边界。无效请求不能改变上一次成功保存的页码。',
    collection:'遇到年份相同的两期杂志，题目要你保留先到的还是后到的？',
    aggregation:'两份清单可能引用同一篇文章。文章阅读时间变了，旧的总数还能直接用吗？',
    inheritance:'新对象同时需要父类的编号和自己的大小。先看父类构造方法接收哪些参数。',
    polymorphism:'对列表里每个对象调用同名方法。每个对象按自己的规则算费用。'
  };
  // Use the same six Paper 4 tasks and tests as the existing practice area.
  for(const task of window.OOPTasks||[]){
    register({...task,zh:zh[task.id],prompt:'Python · '+task.title+'\n'+task.brief+'\n'+
      task.requirements.map(s=>'• '+s).join('\n')+'\nSubmit the complete program, including any supplied classes.'});
  }

  register({
    id:'queue',title:'Circular queue',
    prompt:'Python · Circular queue\nA print queue has a fixed capacity of at least 1. Complete PrintQueue(size). Use the supplied list without resizing it. front is the index of the next job to remove. count is the number of jobs.\n'+
      '• put(job) adds an integer at the rear and returns True. If full, return False and leave the queue unchanged.\n'+
      '• take() removes and returns the oldest job. If empty, return None and leave the queue unchanged.\n'+
      '• Move front to the next index after each removal. Wrap around at the end of the list.',
    starter:'class PrintQueue:\n    def __init__(self, size):\n        self.jobs = [None] * size\n        self.front = 0\n        self.count = 0\n\n    def put(self, job):\n        pass\n\n    def take(self):\n        pass\n',
    example:'q = PrintQueue(2)\nq.put(12)\nq.put(25)\nq.take()    # 12\nq.put(39)   # True\nq.take()    # 25',
    zh:'画两个格子。队首向后移动后，空出的是哪一格？下标走到列表末尾后应该回到哪里？',
    tests:[
      test('Empty queue','q = PrintQueue(3)\nassert q.take() is None\nassert (q.front, q.count) == (0, 0)','Check count before reading or moving front.'),
      test('First in, first out','q = PrintQueue(4)\nassert q.put(10) is True\nassert q.put(20) is True\nassert q.take() == 10\nassert (q.front, q.count) == (1, 1)\nassert q.take() == 20','Read the old front before advancing it.'),
      test('Full queue','q = PrintQueue(2)\nq.put(30)\nq.put(40)\nassert q.put(50) is False\nassert (q.front, q.count, len(q.jobs)) == (0, 2, 2)\nassert q.take() == 30\nassert q.take() == 40','Test for a full queue before writing to any slot.'),
      test('Reuse the first slot','q = PrintQueue(3)\nq.put(5)\nq.put(8)\nq.put(11)\nq.take()\nassert q.put(14) is True\nassert q.jobs == [14, 8, 11]\nassert (q.take(), q.take(), q.take()) == (8, 11, 14)','Track front and count. Reduce the next free index modulo the capacity.'),
      test('Capacity of one','q = PrintQueue(1)\nq.put(0)\nassert q.take() == 0\nassert q.front == 0\nassert q.take() is None\nassert q.put(7) is True\nassert q.take() == 7','A valid job can be zero. A queue of size one always uses index 0.')
    ]
  });
  register({
    id:'stack',title:'Bounded stack',
    prompt:'Python · Bounded stack\nComplete the Stack class. Stack(size) creates an empty stack with a fixed capacity of at least 1. Items are integers.\n'+
      '• push(item) adds an item and returns True. If full, return False without changing the stack.\n'+
      '• pop() removes and returns the last item pushed. peek() returns the same item without removing it.\n'+
      '• Both pop() and peek() return None on an empty stack.',
    starter:'class Stack:\n    def __init__(self, size):\n        self.size = size\n        self.items = []\n\n    def push(self, item):\n        pass\n\n    def pop(self):\n        pass\n\n    def peek(self):\n        pass\n',
    example:'s = Stack(2)\ns.push(5)\ns.push(8)\ns.peek()  # 8\ns.pop()   # 8\ns.pop()   # 5',
    zh:'先区分读取栈顶和移除栈顶。栈满时，原来的元素是否还在？',
    tests:[
      test('Empty stack','s = Stack(2)\nassert s.peek() is None\nassert s.pop() is None','Check for an empty stack before indexing.'),
      test('Peek twice','s = Stack(2)\nassert s.push(0) is True\nassert s.peek() == 0\nassert s.peek() == 0\nassert s.pop() == 0','A peek leaves the item in place. Zero is a valid item.'),
      test('Last in, first out','s = Stack(3)\ns.push(4)\ns.push(6)\ns.push(8)\nassert (s.pop(), s.pop(), s.pop()) == (8, 6, 4)','Remove the most recently pushed item first.'),
      test('Full stack','s = Stack(1)\ns.push(11)\nassert s.push(12) is False\nassert s.pop() == 11\nassert s.push(13) is True\nassert s.pop() == 13','Reject an extra push without replacing an existing item.'),
      test('Two independent stacks','a = Stack(2)\nb = Stack(2)\na.push(9)\nb.push(1)\nassert (a.peek(), b.peek()) == (9, 1)','Each object needs its own list.')
    ]
  });
  register({
    id:'walk',title:'Linked list traversal',
    prompt:'Python · Linked list traversal\nWrite traverse(data, link, head). The two lists use indices starting at 0. data[i] is an integer. link[i] is the index of the next node, or -1 at the end.\n'+
      '• Start at index head. Return a new list of the data values you visit, in order. Ignore unused nodes.\n'+
      '• If head is -1, return an empty list. Leave both input lists unchanged. All links are valid and there are no cycles.',
    starter:'def traverse(data, link, head):\n    result = []\n    current = head\n    # Follow links until the end of the list.\n    pass\n',
    example:'traverse([14, 25, 39], [1, -1, 0], 2)  # [39, 14, 25]',
    zh:'先把当前下标写下来。Data 中的数是要读的值，Link 决定下一个下标。遇到 -1 就停止。',
    tests:[
      test('Empty list','assert traverse([], [], -1) == []\nassert traverse([9], [-1], -1) == []','Check head before using it as an index.'),
      test('Index zero','assert traverse([17], [-1], 0) == [17]','Zero is a valid index.'),
      test('Follow the links','assert traverse([7, 4, 9, 2], [2, -1, 1, 0], 3) == [2, 7, 9, 4]','The next index comes from link[current].'),
      test('Unused nodes and repeated data','assert traverse([8, 1, 8, 3], [-1, -1, 0, 2], 3) == [3, 8, 8]','The same data can occur at two different nodes. Ignore any unreachable node.'),
      test('Keep the input lists','data = [0, 2, 3]\nlink = [2, 0, -1]\nassert traverse(data, link, 1) == [2, 0, 3]\nassert data == [0, 2, 3]\nassert link == [2, 0, -1]','Use a separate variable for the current index.')
    ]
  });
  register({
    id:'binary',title:'Binary search with a trace',
    prompt:'Python · Binary search with a trace\nWrite search(values, target). The list contains distinct integers in ascending order. Indices start at 0. Leave the list unchanged.\n'+
      '• Start with low = 0 and high = len(values) - 1. While low <= high, use mid = (low + high) // 2. Exclude mid from the next search after a miss.\n'+
      '• Return a tuple (index, visited). Use -1 for a missing target. visited is a list of all indices tested, including the match.',
    starter:'def search(values, target):\n    low = 0\n    high = len(values) - 1\n    visited = []\n    # Search the interval and record each index.\n    pass\n',
    example:'search([2, 6, 7, 9], 9)  # (3, [1, 2, 3])',
    zh:'先写出 low、high、mid。比较失败时，下一轮还会包括刚试过的 mid 吗？注意返回的是下标。',
    tests:[
      test('Empty input','assert search([], 4) == (-1, [])','An empty interval has no middle index.'),
      test('Match at the midpoint','assert search([4, 7, 10, 18, 24], 10) == (2, [2])','Record the matching index as well.'),
      test('Last element of an even list','assert search([2, 3, 6, 8, 9, 10], 10) == (5, [2, 4, 5])','Use integer division and move low beyond the previous midpoint.'),
      test('First element and final interval','assert search([-5, 0, 8, 17, 19, 25, 34], -5) == (0, [3, 1, 0])\nassert search([9], 9) == (0, [0])','One candidate remains when low equals high.'),
      test('Missing values','a = [1, 3, 7, 11]\nassert search(a, 4) == (-1, [1, 2])\nassert search(a, 15) == (-1, [1, 2, 3])\nassert a == [1, 3, 7, 11]','Stop when the interval becomes empty. Keep the trace even on a miss.')
    ]
  });
  register({
    id:'recursive',title:'Recursive total',
    prompt:'Python · Recursive total\nWrite a recursive function total(n, start). n is an integer from 0 to 50. start is an integer.\n'+
      '• If n is 0, return start. Otherwise return n plus the result of total(n - 1, start).\n'+
      '• Use a recursive call. Do not use a loop or a formula. Be ready to explain the calls in return order.',
    starter:'def total(n, start):\n    # Write the base case and the recursive case.\n    pass\n',
    example:'total(3, 5)  # 11, from 5 + 1 + 2 + 3',
    note:'The checks compare return values. Your teacher will look for the recursive call.',
    zh:'从 n 等于 0 的调用开始往回推。每返回一层，加的是哪一个数？',
    tests:[
      test('Base case','assert total(0, 7) == 7\nassert total(0, -2) == -2','Use the supplied start value in the base case.'),
      test('One call','assert total(1, 6) == 7','Add the current n after the smaller call returns.'),
      test('Several returns','assert total(4, 0) == 10\nassert total(5, 3) == 18','Trace the return values from n = 0 upwards.'),
      test('Negative start','assert total(3, -8) == -2','Include start exactly once.'),
      test('Separate calls','assert total(50, 1) == 1276\nassert total(2, 5) == 8','A new call starts with its own arguments.')
    ]
  });
  return Object.freeze({tasks:Object.freeze(tasks),match,unfinished,checks});
})();
;
'use strict';

// A receipt may carry one fixed-format summary per answer. Counters live
// only in the current editor. No event list, text or timestamps cross this
// boundary. A missing or unfamiliar summary leaves the homework readable.
window.WeeklyProcess=(()=>{
  const flow=['','I can explain it','Not sure yet','I need help'];
  const difficulty=['','Reading the question','Choosing a method','Following the steps','Checking my result','No difficulty'];
  const trace=['','First try correct','Correct after retry','Explanation shown','Tried, not solved'];
  const shape=/^1:[0-9]{1,3}:[0-3]:[0-5]:[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}:(-|[01]{5}):(-|[01]{5}):[01]:[01]:[0-4]:[0-2]$/;
  const full='11111';
  const passed=mask=>mask.split('1').length-1;
  function encode(r){
    return [1,r.time,r.ready,r.hard,r.runs,r.errors,r.checks,r.first,r.last,r.retry,r.hint,r.trace,r.review].join(':');
  }
  function decode(code){
    if(typeof code!=='string'||!shape.test(code))return null;
    const a=code.split(':');
    const r={time:+a[1],ready:+a[2],hard:+a[3],runs:+a[4],errors:+a[5],checks:+a[6],
      first:a[7],last:a[8],retry:+a[9],hint:+a[10],trace:+a[11],review:+a[12]};
    if(encode(r)!==code||r.time>240||r.errors>r.runs||r.checks>r.runs||
      (r.runs<99&&r.errors+r.checks>r.runs)||!!r.checks!==(r.first!=='-')||
      (r.last!=='-'&&(!r.checks||(r.checks===1&&r.last!==r.first)))||
      (r.retry&&r.checks<2))return null;
    return r;
  }
  function valid(s,codes){
    return Array.isArray(codes)&&s.questions.length===codes.length&&s.questions.every((q,i)=>{
      const r=decode(codes[i]);
      if(!r)return false;
      const task=window.WeeklyPython?.match(s.course,q);
      if(!task&&(r.checks||r.hint||r.trace))return false;
      return !r.runs||!!task||s.course==='g12'&&q.startsWith('Python · ');
    });
  }
  function collector(n,clock=()=>Date.now()){
    let prior=-1,at=0;
    const rows=Array.from({length:n},()=>({time:0,ready:0,hard:0,runs:0,errors:0,checks:0,
      first:'-',last:'-',retry:0,hint:0,trace:0,review:0}));
    const changed=new Set(),elapsed=rows.map(()=>0);
    const count=(r,key)=>{r[key]=Math.min(99,r[key]+1);};
    function touch(i){
      const now=clock(),gap=now-at;
      if(prior===i&&gap>0&&gap<=60000){
        elapsed[i]+=gap;
        rows[i].time=Math.min(240,Math.floor(elapsed[i]/15000));
      }
      at=now;prior=i;
    }
    function event(i,type,value){
      const r=rows[i];
      if(type!=='result')touch(i);
      switch(type){
        case 'edit':
          if(r.review)r.review=2;
          if(r.checks){r.last='-';changed.add(i);}
          break;
        case 'review':if(!r.review)r.review=1;break;
        case 'ready':if(flow[value])r.ready=r.ready===value?0:value;break;
        case 'hard':if(difficulty[value])r.hard=r.hard===value?0:value;break;
        case 'hint':r.hint=1;break;
        case 'trace':
          if(!r.trace||r.trace===4)r.trace=value==='reveal'?3:value==='correct'?(r.trace?2:1):4;
          break;
        case 'result':{
          // Only the five Boolean outcomes of a completed, non-starter
          // check enter the comparison. Failed loads and stops never do.
          if(value==='error'){count(r,'runs');count(r,'errors');break;}
          if(value==='run'){count(r,'runs');break;}
          if(typeof value!=='string'||!/^[01]{5}$/.test(value))break;
          count(r,'runs');count(r,'checks');
          if(!r.retry&&changed.has(i))r.retry=1;
          if(r.first==='-')r.first=value;
          r.last=value;changed.delete(i);
          break;
        }
      }
    }
    return {event,touch,snapshot:()=>rows.map(encode)};
  }
  const duration=t=>t===240?'60+ min':(t/4)+' min';
  function describe(r,task){
    const parts=[];
    if(r.time)parts.push('Active estimate '+duration(r.time));
    if(r.runs)parts.push('Runs '+r.runs+' · Errors '+r.errors);
    if(r.checks){
      parts.push('Checks '+r.checks+' · First '+passed(r.first)+'/5 · Submitted code '+
        (r.last==='-'?'not rechecked':passed(r.last)+'/5')+(r.retry?' · Rechecked after editing':''));
      if(task)for(const [mask,title] of [[r.first,'First misses'],[r.last,'Final misses']]){
        if(mask!=='-'&&mask!==full)parts.push(title+' · '+task.tests.filter((_,j)=>mask[j]==='0').map(t=>t.name).join(', '));
      }
    }
    if(r.hint)parts.push('Chinese hint opened');
    if(r.trace)parts.push('Trace · '+trace[r.trace]);
    if(r.review)parts.push(r.review===2?'Edited after opening review':'Opened review');
    if(r.hard)parts.push(difficulty[r.hard]);
    if(r.ready)parts.push(flow[r.ready]);
    return parts.join('  /  ')||'No activity to summarise on this visit.';
  }
  return Object.freeze({collector,valid,encode,decode,describe,full,passed,flow,difficulty,duration});
})();
;
'use strict';

// Student only. This controller lives for one editable sheet, never for
// a receipt or teacher view. Emit only bounded signals to the local preview.
window.WeeklyEditor=(()=>{
  const {add,action,field,status}=window.Weekly,P=window.WeeklyPython;
  const button=(host,cls,label,fn)=>{
    const b=action(host,label,fn);b.className=cls;return b;
  };
  // A separate, small input to reason about. Students can trace it on paper
  // before testing, or explain a boundary after all examples pass.
  const traces={
    bookmark:['A 30-page log is at 12. After set_page(8) and set_page(31), which page is saved?',8,'8 is valid. The rejected call leaves 8 in place.'],
    counter:['a and b start at 0. Call a.add(4), b.add(6), a.add(2). What is a.value?',6,'Only the two calls on a contribute to its value.'],
    constructor:['a = Book("Ice", 2003) and b = Book("Ash", 2019). What does a.get_year() return?',2003,'Each object keeps its own year.'],
    setter:['A 60-page log accepts page 41 and then rejects −2. How many pages are left?',19,'The bookmark is still 41. Subtract it from 60.'],
    collection:['The issue years are 2010, 2012, 2012, 2018. How many are from 2012 onwards?',3,'Count both issues from 2012 and the one from 2018.'],
    aggregation:['One article appears twice in the same list. Its time changes from 4 to 7 minutes. What is the new total?',14,'Both entries refer to the same article. Each now contributes 7.'],
    inheritance:['A file is 17 KiB. Exactly 17 KiB is free. What Boolean should fits(17) return?','True','An exact fit is allowed.'],
    polymorphism:['One student loan and one staff loan are each 10 days late. Give the combined fee in cents.',62,'The student pays 8 × 4. The staff fee is capped at 30.'],
    queue:['A queue of size 4 has front = 3 and count = 2. Which index receives the next job?',1,'Indices 3 and 0 are in use. (3 + 2) MOD 4 = 1.'],
    stack:['Push 11, push 6, peek, pop, then peek again. What does the last peek return?',11,'The first peek leaves 6 in place. The pop removes it.'],
    walk:['data = [5, 2, 9], link = [1, -1, 0], head = 2. What is the second data value visited?',5,'Start at index 2 and follow link[2] to index 0. Read data[0].'],
    binary:['Search [3, 6, 8, 9, 14, 21] for 14. Which index is tested second?',4,'Test index 2 first. The next interval is 3 to 5, so the middle index is 4.'],
    recursive:['In total(4, 2), what does the inner call total(2, 2) return?',5,'total(0, 2) returns 2. Add 1, then 2.']
  };
  function trace(box,task,signal){
    const [question,expected,why]=traces[task.id];
    const area=add(box,'section','wk-plan');
    add(area,'strong','wk-kicker','TRACE ONE CASE');
    const input=field(area,question,'input','',32),message=status(area);
    const bar=add(area,'div','wk-buttons');
    const check=action(bar,'Check prediction',()=>{
      if(!input.value.trim()){message('Enter a prediction first.',true);return;}
      const match=input.value.trim().toLowerCase()===String(expected).toLowerCase();
      signal('trace',match?'correct':'wrong');
      if(match){message('Correct. '+why);finish();}
      else{
        message('Trace each step again. '+task.zh,true);
        explain.hidden=false;
      }
    });
    const explain=action(bar,'Show explanation',()=>{signal('trace','reveal');message('Answer · '+expected+'. '+why);finish();});
    explain.hidden=true;
    function finish(){input.disabled=true;check.disabled=explain.disabled=true;bar.hidden=true;}
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();check.click();}};
    input.focus();
  }

  function create(active){
    let running=null,saving=false;
    const editors=[];
    function sync(){for(const editor of editors)editor.sync();}
    function stop(){
      const job=running;
      if(!job)return;
      running=null;job.control.abort();job.report.textContent='Stopped.';sync();
    }
    function lock(value){saving=value;if(value)stop();sync();}
    function mount(host,input,task,signal=()=>{}){
      const coach=window.CodeCoach;
      const tools=add(host,'div','wk-code');
      input.rows=Math.min(22,Math.max(9,task?.starter.split('\n').length||0,input.value.split('\n').length+1));
      input.className='wk-source';input.wrap='off';
      input.autocapitalize='off';input.autocomplete='off';input.setAttribute('autocorrect','off');
      const bar=add(tools,'div','wk-buttons'),report=add(tools,'div','wk-report');
      report.setAttribute('role','status');
      const output=coach?.create({input,task,report,add,button,homework:true});
      const check=task&&action(bar,'Check code',()=>run(true),true);
      const play=action(bar,'Run code',()=>run(false),!task);
      const cancel=action(bar,'Stop',stop);
      const insert=task&&action(bar,'Insert starter',()=>{
        if(!active()||saving||input.value.trim())return;
        input.value=task.starter;input.oninput();input.focus();
      });
      const indent=coach&&action(bar,'Indent',coach.bindEditor(input,()=>run(!!task)));
      const support=add(tools,'div','wk-buttons wk-help');
      if(task){
        const hint=action(support,'Hint in Chinese',()=>{
          tip.hidden=!tip.hidden;hint.setAttribute('aria-expanded',String(!tip.hidden));
          if(!tip.hidden)signal('hint');
        });
        hint.lang='zh-CN';hint.setAttribute('aria-expanded','false');
        const tip=add(tools,'p','wk-notice',task.zh);tip.lang='zh-CN';tip.hidden=true;
        action(support,'Trace one case',()=>{
          if(!active())return;
          if(!mini.children.length)trace(mini,task,signal);
          else mini.hidden=!mini.hidden;
        });
        const mini=add(tools,'div');
      }
      const detail=add(tools,'details','wk-code-info');
      add(detail,'summary','','How checks work');
      add(detail,'p','wk-sub','Run code shows printed output. Use built-in Python only. Imports, files and input() are unavailable. Ctrl/⌘ + Enter runs the main action. Esc then Tab leaves the editor.');
      if(task)for(const t of task.tests)add(detail,'p','wk-sub',t.name);
      function refresh(){
        const here=running?.input===input;
        play.disabled=saving||!!running;
        if(check)check.disabled=play.disabled;
        if(indent)indent.disabled=saving;
        if(insert){insert.hidden=!!input.value.trim();insert.disabled=saving||here;}
        cancel.hidden=!here;cancel.disabled=!here;
      }
      function edited(){
        if(running?.input===input)stop();
        report.replaceChildren();refresh();
      }
      editors.push({sync:refresh});refresh();

      async function run(mark){
        if(!active()||saving||running)return;
        const source=input.value;
        if(!source.trim()){
          report.textContent=task?'Write some Python or insert the starter.':'Write some Python first.';
          input.focus();return;
        }
        if(!output||!window.PythonPractice?.run||typeof AbortController==='undefined'){
          report.textContent='Python is unavailable in this view. Your code can still be saved and submitted.';return;
        }
        const job=running={input,report,control:new AbortController()};
        const live=()=>active()&&running===job&&!job.control.signal.aborted&&source===input.value;
        const notify=message=>{if(live())report.textContent=message;};
        signal('start');
        sync();notify('Starting Python…');
        try{
          const result=await window.PythonPractice.run(source,mark?P.checks(task,source):[],job.control.signal,notify);
          if(!live())return;
          output.display(result,mark);
          if(result.message)signal('result','error');
          else if(!mark||P.unfinished(task,source))signal('result','run');
          else if(Array.isArray(result.rows)&&result.rows.length===5&&task.tests.length===5&&
            result.rows.every(x=>typeof x?.ok==='boolean'))
            signal('result',result.rows.map(x=>Number(x.ok)).join(''));
          if(mark&&!result.message&&result.rows?.length===task.tests.length&&result.rows.every(x=>x?.ok===true)){
            add(report,'p','wk-sub','Now try Trace one case. Explain the result without running the program.');
          }
          report.scrollIntoView({block:'nearest'});
        }catch(e){notify(e?.message||'Python could not run. Try again.');}
        finally{if(running===job){running=null;sync();}}
      }
      return edited;
    }
    return {mount,stop,lock};
  }
  return Object.freeze({create});
})();
;
'use strict';

window.WeeklyStudent=(()=>{
  const W=window.Weekly,P=window.WeeklyProcess,{add,action,field,select,status}=W;
  const cloud=window.ClassCloud;
  // Only the standalone demo has a deadline collector. The live service
  // treats the due date as a late marker until the teacher closes collection.
  const collects=s=>!!(s.due&&cloud?.previewDeadlines&&window.StudyDesk);
  const closed=s=>!s.open||collects(s)&&window.StudyDesk.closed(s.due);
  const state=s=>!s.open?'CLOSED':closed(s)?'PAST DUE':'OPEN';
  const course=()=>cloud.g12?'g12':'g11';
  let guard=null,dispose=null;
  const prepareLeave=()=>!guard||guard();
  function stop(){dispose?.();guard=dispose=null;}

  function entry(app,open){
    if(!cloud?.weekly)return;
    const row=add(app,'section','wk wk-entry');
    add(row,'strong','',course().toUpperCase()+' · Weekly assignments and checks');
    action(row,'Week 2 onwards →',open);
  }

  const dueDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Shanghai'});
  function detail(s,status){
    if(!status)return 'Open to check your submission';
    const {draft,version,feedback}=status;
    const received=version?'V'+version+' received':'';
    if(!s.open)return ['Closed',received||'No submission',feedback?'Feedback ready':''].filter(Boolean).join(' · ');
    if(draft)return [received,'V'+draft+' draft · Not submitted'].filter(Boolean).join(' · ');
    if(version)return received+(feedback?' · Feedback ready':' · Awaiting feedback');
    return 'Not submitted';
  }
  function pick(sheets,today){
    // Unfinished work first. Among similarly urgent weeks, prioritise a
    // current deadline over older assignments still accepting late work.
    function priority(s){
      const pending=s.open&&s.status&&(s.status.draft||!s.status.version);
      if(pending)return s.due&&s.due<today?2:0;
      if(!s.status)return 3;
      return s.status.feedback?4:5;
    }
    return [...sheets].sort((a,b)=>priority(a)-priority(b)||
      (priority(a)===0?(a.due||'9999').localeCompare(b.due||'9999'):0)||W.byWeek(a,b))[0];
  }
  // This footer belongs to the homework card, not the daily goal count.
  function today(host,open){
    if(!cloud?.weekly)return;
    const api=cloud.weekly(course());
    if(!api.agenda)return;
    const row=add(host,'div','wk-next');
    row.hidden=true;
    let request=0;
    async function update(fresh=false){
      const token=++request;
      let data;
      try{data=await api.agenda(fresh);}
      catch{/* The Week 1 controls remain usable during a connection issue. */}
      if(!row.isConnected||token!==request)return;
      row.replaceChildren();row.hidden=data?.count===0;
      if(row.hidden)return;
      if(!data){
        action(row,'Check weekly assignments →',()=>open());
        return;
      }
      const check=data.pending?.[0],s=pick(data.sheets,W.day(new Date().toISOString()));
      const lead=action(row,'',()=>check?open(null,check):open(W.key(s)));
      lead.className='wk-next-lead';
      const body=add(lead,'span','wk-next-copy');
      const name=check?check.title:W.titleOf(s);
      add(body,'strong','',name);
      let label;
      if(check){
        label='Open check · '+W.taskTitle(check)+(data.pending.length>1?' · '+(data.pending.length-1)+' more':'');
      }else{
        const {status}=s;
        const pending=status&&s.open&&(!status.version||status.draft);
        const deadline=pending&&s.due?' · Due '+dueDate.format(new Date(s.due+'T00:00:00+08:00')):'';
        label=(pending?(status.draft?'Continue V'+status.draft+' draft · Not submitted':'Start assignment'):
          detail(s,status))+deadline;
      }
      add(body,'span','',label);
      add(lead,'span','wk-next-arrow','›').setAttribute('aria-hidden','true');
      action(row,'All weeks',()=>open()).className='wk-next-all';
      if(data.pending===null)add(row,'span','wk-next-warn','Checks unavailable. Open All weeks to retry.');
    }
    update();
    return update;
  }

  function mount(app,back,initialKey,initialCheck,locate){
    stop();
    const api=cloud.weekly(course());
    const panel=add(app,'section','wk wk-student');
    let page=0,busy=false,dirty=false,editor;
    const active=token=>panel.isConnected&&token===page;
    guard=()=>!busy&&(!dirty||window.confirm('Leave without saving these changes? Saved drafts and submissions will stay in your account.'));
    function warn(event){if(dirty||busy){event.preventDefault();event.returnValue='';}}
    window.addEventListener('beforeunload',warn);
    dispose=()=>{page++;editor?.stop();window.removeEventListener('beforeunload',warn);};
    const leave=()=>{if(prepareLeave()){stop();back();}};
    function show(){
      page++;editor?.stop();editor=null;panel.replaceChildren();busy=dirty=false;
      return page;
    }
    async function list(){
      const token=show();
      const bar=add(panel,'div','wk-bar');
      action(bar,'‹ Today',leave);
      add(bar,'span','wk-kicker',course().toUpperCase()+' · HOMEWORK');
      window.StudyDesk?.notes(bar,cloud.code,'Weekly assignments');
      add(panel,'h1','','Weekly assignments');
      const note=status(panel);
      note('Checking your class…');
      try{
        const key=initialKey,check=initialCheck;
        if(key&&key!=='wrong-class'&&api.sheet){
          const selected=await api.sheet(key);
          if(!active(token))return;
          if(selected){initialKey=null;return load(selected);}
        }
        if(check&&api.assigned){
          const [s,t]=await Promise.all([api.sheet(check.sheet),api.assigned(check)]);
          if(!active(token))return;
          if(s&&t?.state==='sent'&&t.question<s.questions.length){
            initialCheck=null;return openCheck(s,t);
          }
        }
        const all=await api.sheets();
        if(!active(token))return;
        initialKey=initialCheck=null;
        const selected=key&&all.find(s=>W.key(s)===key);
        if(selected)return load(selected);
        if(!key)locate?.(null);
        note(key?'This assignment is unavailable for your class. Check the link and student account.':
          all.length?'Select a week to see your private draft, receipts and feedback.':'No new weeks yet. You can find Week 1 on Today.',!!key);
        if(all.length)checks(token,add(panel,'div'),all,check);
        const cards=[];
        for(const s of all){
          const card=add(panel,'article','wk-box');
          add(card,'span','wk-kicker',s.year+' · '+state(s));
          add(card,'h2','',W.titleOf(s));
          add(card,'p','wk-sub',info(s));
          if(api.summary&&!cloud.demo){
            const state=add(card,'p','wk-receipt','Checking receipt…');
            cards.push({s,state});
          }
          action(card,closed(s)?'View previous work':'Open assignment →',()=>load(s),!closed(s));
        }
        // Keep the list immediately navigable, even if one receipt fails.
        // Read only a small batch until the learner asks for older results.
        async function more(){
          const batch=cards.splice(0,5);
          await Promise.all(batch.map(async({s,state})=>{
            let status;
            try{status=await api.summary(s);}catch{}
            if(!active(token))return;
            state.textContent=detail(s,status);
            if(status?.draft||status?.feedback)state.className+=' wk-ready';
          }));
        }
        if(cards.length){
          for(const c of cards.slice(5))c.state.textContent='';
          more();
          if(cards.length){
            const next=action(panel,'Check older receipts',async()=>{
              next.disabled=true;
              await more();
              if(!active(token))return;
              next.disabled=false;next.hidden=!cards.length;
            });
          }
        }
      }catch{
        if(active(token))note('Could not load weekly assignments. Week 1 is still available on Today.',true);
      }
      if(active(token))action(panel,'Refresh weeks',list);
    }
    // Keep check retrieval independent. An unavailable inbox must not
    // block the homework list, drafts or existing receipts.
    async function checks(token,slot,sheets,requested){
      const note=status(slot);note('Checking for new questions…');
      try{
        const rows=await api.inbox();
        if(!active(token))return;
        const index=new Map(sheets.map(s=>[W.key(s),s]));
        if(rows.some(t=>!index.has(t.sheet)))throw Error('Refresh weeks');
        const pending=rows.filter(t=>t.state==='sent'),sent=rows.filter(t=>t.state==='answered');
        slot.replaceChildren();
        if(requested){
          const match=pending.find(t=>t.sheet===requested.sheet&&t.stage===requested.stage&&t.version===requested.version&&
            t.question<index.get(t.sheet).questions.length);
          if(match)return openCheck(index.get(match.sheet),match);
          add(slot,'p','wk-sub','That check is no longer waiting for an answer.');
        }
        if(pending.length){
          const box=add(slot,'section','wk-notice wk-inbox');
          add(box,'strong','wk-kicker','INDEPENDENT CHECKS · '+pending.length+' TO DO');
          for(const t of pending){
            const s=index.get(t.sheet),bar=add(box,'div','wk-bar');
            add(bar,'span','',W.titleOf(s)+' · '+W.taskTitle(t));
            action(bar,'Open check →',()=>openCheck(s,t),true);
          }
        }
        if(sent.length){
          const archive=add(slot,'details','wk-box');
          const available=sent.filter(t=>t.solution).length;
          add(archive,'summary','','My check receipts · '+sent.length+(available?' · Worked answers · '+available:''));
          archive.open=!!available&&!pending.length;
          for(const t of sent){
            const s=index.get(t.sheet),bar=add(archive,'div','wk-bar');
            add(bar,'span','',W.titleOf(s)+' · '+W.taskTitle(t));
            action(bar,t.solution?'View worked answer':'View receipt',()=>openCheck(s,t));
          }
        }
      }catch{
        if(active(token))note('Checks are unavailable. Refresh weeks to try again. Your homework is below.',true);
      }
    }
    function openCheck(s,t){
      const token=show();
      const nav=add(panel,'div','wk-bar');
      action(nav,'‹ All weeks',()=>{if(prepareLeave())list();});
      add(nav,'span','wk-kicker',W.taskTitle(t));
      add(panel,'h1','','Independent check');
      add(panel,'p','wk-sub',s.year+' · '+W.titleOf(s));
      const box=add(panel,'article','wk-box');
      add(box,'strong','wk-kicker','QUESTION');
      add(box,'p','wk-text wk-prompt',t.prompt);
      if(window.WeeklyPython.match(s.course,s.questions[t.question])){
        const context=add(box,'details','wk-guide');
        add(context,'summary','','Original programming task');
        add(context,'p','wk-text',s.questions[t.question]);
      }
      panel.scrollIntoView({block:'start'});
      if(t.reply){
        add(box,'p','wk-notice','Check sent to your teacher · '+W.date(t.received)+' Shanghai');
        add(box,'h3','',t.reply.stuck?'I am stuck':'Your answer');
        if(t.reply.answer)add(box,'pre','wk-answer',t.reply.answer);
        add(box,'strong','','Your working');
        add(box,'pre','wk-answer',t.reply.working);
        add(box,'p','wk-sub','You reported · '+W.uses[t.reply.help]);
        if(t.solution){
          const model=add(panel,'section','wk-notice');
          add(model,'strong','','Worked answer from your teacher');
          add(model,'p','wk-text',t.solution);
          add(model,'p','wk-sub','Compare each step. Which step would you change?');
          if(t.practice){
            add(model,'p','wk-kicker','NEXT · '+W.focuses[course()][t.practice]);
            action(model,'Start guided practice',()=>{
              if(!active(token))return;
              show();window.WeeklyPractice.mount(panel,course(),t.practice,()=>openCheck(s,t));
            },true);
          }
        }else add(panel,'p','wk-sub','Your teacher will check your method. Your homework mark stays the same.');
        action(panel,'Back to weekly assignments',list);return;
      }
      add(box,'p','wk-sub','Work on your own, without notes or AI. This check does not change your homework mark.');
      const flag=add(box,'label','wk-stuck');
      const stuck=add(flag,'input');stuck.type='checkbox';stuck.checked=false;
      add(flag,'span','','I am stuck');
      const answer=field(box,'Your answer','textarea','',600);
      answer.rows=2;answer.spellcheck=false;
      const working=field(box,'Show one step','textarea','',1200);
      working.rows=3;working.spellcheck=false;
      const tip=add(box,'p','wk-sub');
      const help=select(box,'AI use for this check',{'':'Select one',...W.uses},'');
      const note=status(box);
      const send=action(box,'Submit check',submit,true);
      add(box,'p','wk-sub','One submission. Nothing is sent until you submit. Leaving discards unsent text.');
      function changed(){
        dirty=!!(answer.value||working.value||help.value||stuck.checked);
        tip.textContent=stuck.checked?'You can leave the answer blank. Write the last step you tried or what you do not understand. English or Chinese is fine.':
          'Give one calculation, trace a value or explain why. English or Chinese is fine.';
        note('');
      }
      stuck.onchange=help.onchange=answer.oninput=working.oninput=changed;
      changed();
      async function submit(){
        if(!active(token)||busy)return;
        const reply={answer:answer.value.trim(),working:working.value.trim(),help:help.value,stuck:stuck.checked};
        if(!reply.answer&&!reply.stuck){
          answer.focus();note('Write your answer or choose “I am stuck”.',true);return;
        }
        if(!reply.working){working.focus();note('Show one step or tell your teacher where you got stuck.',true);return;}
        if(!reply.help){help.focus();note('Choose the AI use option for this check.',true);return;}
        if(!W.validReply(reply))return note('Check your answer and working.',true);
        if(!window.confirm('Send this check to your teacher? You cannot edit it after submission.'))return;
        const lock=value=>{busy=value;for(const el of [answer,working,help,stuck,send])el.disabled=value;};
        lock(true);note('Sending…');
        try{
          const saved=await api.answerTask(t,reply);
          if(active(token))openCheck(s,saved);
        }catch(e){
          if(!active(token))return;
          lock(false);
          note(e.code==='conflict'||e.status===403?
            'This check may have closed or been answered elsewhere. Copy your text before reopening the week.':
            'Could not confirm submission. Keep your text here and try again.',true);
        }
      }
    }
    function info(s){
      return s.questions.length+(s.questions.length===1?' question':' questions')+' · '+W.total(s)+
        ' marks'+(s.due?' · Due '+s.due+' at 23:59 Shanghai':' · No due date set');
    }
    function header(s){
      const token=show();
      const bar=add(panel,'div','wk-bar');
      action(bar,'‹ All weeks',()=>{if(prepareLeave())list();});
      add(bar,'span','wk-kicker',course().toUpperCase()+' · '+s.year+' · '+state(s));
      window.StudyDesk?.notes(bar,cloud.code,W.titleOf(s),false,'Notes and answer tools');
      add(panel,'h1','',W.titleOf(s));
      add(panel,'p','wk-sub',info(s));
      return token;
    }
    async function load(s){
      locate?.(W.key(s));
      const token=header(s),note=status(panel);
      note('Checking drafts and receipts…');
      try{
        const data=await api.work(s);
        if(active(token))draw(s,data);
      }catch{
        if(!active(token))return;
        note('Could not verify your saved work. Reopen the week to check.',true);
        action(panel,'Retry',()=>load(s));
      }
    }
    function history(s,versions,editing){
      for(const v of versions.slice().reverse()){
        const box=add(panel,'details','wk-box');
        const f=v.feedback;
        add(box,'summary','',W.receipt(s,v)+(f?' · '+W.score(s,f):' · Awaiting feedback'));
        box.open=v===versions.at(-1)&&!editing;
        if(f?.comment)add(box,'p','wk-notice wk-text',f.comment);
        s.questions.forEach((q,i)=>{
          add(box,'h3','','Q'+(i+1)+(f?' · '+f.marks[i]+' / '+s.maxima[i]:''));
          add(box,'p','wk-text',q);
          add(box,'pre','wk-answer',v.answers[i]);
          add(box,'p','wk-sub','You reported · '+(W.uses[v.help[i]]||'Not declared'));
          if(v.process)add(box,'p','wk-sub','Shared summary · '+P.describe(P.decode(v.process[i]),window.WeeklyPython.match(s.course,q)));
        });
      }
    }
    function draw(s,data,revise=false){
      const {versions,draft}=data,latest=versions.at(-1),n=versions.length+1;
      const token=header(s),canEdit=!closed(s)&&n<=10;
      const cache=cloud.code?window.StudyDesk?.recovery('cs-resume:'+cloud.code+':'+course()+':'+W.key(s)+':'+n):null;
      let local=null;
      try{if(cache)local=cache.read();}catch{}
      if(!local||!W.answers(s,local.answers,true))local=null;
      const timed=collects(s);
      const editing=canEdit&&(!latest||draft||revise||local);
      if(s.open&&closed(s)){
        add(panel,'p','wk-notice','Read only. Refresh to check your receipt if automatic submission is still in progress.');
        if(draft)action(panel,'Refresh receipt',()=>load(s));
      }
      if(!s.open)add(panel,'p','wk-notice','Collection is closed. Your previous work is still available.');
      if(!editing){
        if(local&&JSON.stringify(local.answers)!==JSON.stringify(draft?.answers)){
          const box=add(panel,'section','wk-box');add(box,'h2','','Local draft · Not submitted');
          local.answers.forEach((a,i)=>add(box,'pre','wk-answer','Q'+(i+1)+'  '+a));
        }
        if(latest){
          add(panel,'p','wk-notice','Submitted to your teacher · '+W.receipt(s,latest));
          if(canEdit)action(panel,'Revise for V'+n,()=>draw(s,data,true));
          else if(n>10)add(panel,'p','wk-sub','All 10 versions have been submitted.');
        }
        if(draft||!latest){
          const box=add(panel,'section','wk-box');
          add(box,'h2','',draft?'Private draft · Not submitted':'No submission');
          s.questions.forEach((q,i)=>{
            add(box,'p','wk-text','Q'+(i+1)+'   '+q);
            if(draft)add(box,'pre','wk-answer',draft.answers[i]||'No answer');
          });
        }
        history(s,versions,false);
        action(panel,'Refresh weeks',list);return;
      }
      const intro=add(panel,'div','wk-notice');
      add(intro,'strong','','V'+n+' · '+W.policies[s.policy]);
      add(intro,'p','',timed?'Your latest synced, non-empty draft will be submitted at the deadline, even if incomplete. AI use choices are saved with your answers. Blank choices are marked as undeclared.':'Answers save privately as you type. Select Submit to send your answers and AI use choices to your teacher.');
      add(intro,'p','','An optional summary of this visit stays here unless you share it below. You can preview it before submitting. It does not change your mark.');
      if(latest)add(intro,'p','','V'+latest.version+(timed?' was submitted. You can resubmit your edits or wait for automatic submission at the deadline.':' is still submitted. Your edits stay private until you submit again.'));
      const source=draft?.answers||latest?.answers||s.questions.map(()=>'');
      let saved=[...source],stamp=draft?.stamp||null;
      let timer,inFlight,blocked=false,cacheValue;
      let savedHelp=draft?.declarations||source.map(()=>'');
      const liveStatus=add(intro,'p','wk-sub');
      liveStatus.setAttribute('role','status');
      const recovery=local&&(JSON.stringify(local.answers)!==JSON.stringify(source)||timed&&local.declarations&&JSON.stringify(local.declarations)!==JSON.stringify(savedHelp));
      const restore=recovery&&confirm('Restore unsynced answers from this device? Cancel to keep your account copy and see the local answers below.');
      if(recovery&&!restore){
        const box=add(intro,'details');add(box,'summary','','Unsynced answers on this device');
        local.answers.forEach((a,i)=>add(box,'pre','wk-answer','Q'+(i+1)+'  '+a));
      }
      function backup(){
        if(!cache)return;
        try{
          const next=JSON.stringify({answers:copy(),...(timed?{declarations:declaration()}:{})});
          cache.save(next);cacheValue=next;
        }catch{liveStatus.textContent='Local backup unavailable. Keep this tab open.';}
      }
      function cleaned(){
        if(!cache)return;
        try{if(cacheValue)cache.clear(cacheValue);}catch{}
      }
      const inputs=[],choices=[],onEdit=[],controls=[],stats=P.collector(s.questions.length);
      let sharing=false,preview;
      function refreshPreview(){
        if(!preview?.open)return;
        const codes=stats.snapshot();
        lines.replaceChildren();
        codes.forEach((code,i)=>add(lines,'p','wk-sub','Q'+(i+1)+' · '+P.describe(P.decode(code),tasks[i])));
      }
      const tasks=s.questions.map(q=>window.WeeklyPython.match(s.course,q));
      const runnable=i=>s.course==='g12'&&(tasks[i]||s.questions[i].startsWith('Python · '));
      if(s.questions.some((_,i)=>runnable(i))){
        editor=window.WeeklyEditor.create(()=>active(token));
        add(intro,'p','','Python runs here. Output and prediction text stay private. You may share test results and the trace outcome in the summary.');
      }
      s.questions.forEach((q,i)=>{
        const card=add(panel,'section','wk-box');
        add(card,'h2','','Q'+(i+1)+' · '+s.maxima[i]+(s.maxima[i]===1?' mark':' marks'));
        add(card,'p','wk-text',q);
        const task=tasks[i],coding=runnable(i);
        if(task){
          if(task.note)add(card,'p','wk-sub',task.note);
          const demo=add(card,'details','wk-code-info');
          add(demo,'summary','','Starter and example');
          add(demo,'pre','wk-answer',task.starter);
          add(demo,'pre','wk-answer',task.example);
        }else if(coding)add(card,'p','wk-sub','Custom Python question. Run your code and check the printed output yourself.');
        const answer=field(card,coding?'Your Python code':'Your answer','textarea',restore?local.answers[i]:source[i],4000);
        answer.spellcheck=false;answer.rows=5;
        if(!coding)window.StudyDesk?.weekly(card,answer,q);
        card.addEventListener?.('focusin',e=>{
          if(!busy&&e.target.matches('.sd-inline,.sd-port'))stats.touch(i);
        });
        inputs.push(answer);
        const signal=(type,value)=>{
          if(!active(token)||busy)return;
          stats.event(i,type,value);refreshPreview();
        };
        answer.onfocus=()=>{if(!busy)stats.touch(i);};
        if(coding)onEdit[i]=editor.mount(card,answer,task,signal);
        const review=add(card,'details','wk-code-info');
        add(review,'summary','','Review my answer · optional');
        add(review,'p','wk-sub',coding?
          'Trace one normal case and one boundary. Explain what changes and what stays the same.':
          'Read the command word again. Did you answer every part? Check one step and any units.');
        review.ontoggle=()=>{if(review.open&&answer.value.trim())signal('review');};
        function reflection(title,key,options){
          add(review,'strong','',title);
          const row=add(review,'div','wk-buttons wk-reflect');
          const buttons=options.slice(1).map((label,j)=>{
            const b=action(row,label,()=>{
              if(busy||!active(token))return;
              signal(key,j+1);
              const choice=P.decode(stats.snapshot()[i])[key];
              buttons.forEach((btn,k)=>btn.setAttribute('aria-pressed',String(choice===k+1)));
            });
            b.setAttribute('aria-pressed','false');controls.push(b);return b;
          });
        }
        reflection('What was hardest?','hard',P.difficulty);
        reflection('Can you explain one step?','ready',P.flow);
        add(review,'p','wk-sub','To show your teacher these choices, share the summary below when you submit.');
        const help=select(card,'AI use for this answer',{'':'Select one',...W.uses},'');
        if(timed)help.value=(restore?local.declarations?.[i]:savedHelp[i])||'';
        choices.push(help);
      });
      const consent=add(panel,'section','wk-plan');
      preview=add(consent,'details');
      add(preview,'summary','','Preview learning summary');
      add(preview,'p','wk-sub','This visit only. Time counts short gaps between actions on one question, in 15-second blocks. Gaps over a minute are left out. Counts stop at 99. No typing history, clipboard or other tabs.');
      const lines=add(preview,'div');
      preview.ontoggle=refreshPreview;
      const share=action(consent,'Share summary with teacher',()=>{
        if(busy||!active(token))return;
        sharing=!sharing;
        share.setAttribute('aria-pressed',String(sharing));
        share.textContent=sharing?'Remove summary from submission':'Share summary with teacher';
        sharingNote.textContent=sharing?'After submission, your summary will stay with V'+n+'.':'Optional · Your summary stays on this page.';
        if(sharing){preview.open=true;refreshPreview();}
      });
      share.setAttribute('aria-pressed','false');controls.push(share);
      const sharingNote=add(consent,'p','wk-sub','Optional · Your summary stays on this page.');
      sharingNote.setAttribute('role','status');
      const bar=add(panel,'div','wk-buttons');
      const save=action(bar,'Save private draft',()=>send(false));
      const submit=action(bar,'Submit V'+n,()=>send(true),true);
      const message=status(panel),compare=add(panel,'div');
      const copy=()=>inputs.map(node=>node.value);
      const declaration=()=>choices.map(node=>node.value);
      const changed=()=>copy().some((x,i)=>x!==saved[i])||timed&&declaration().some((x,i)=>x!==savedHelp[i]);
      function setBusy(b){
        busy=b;b=b||closed(s);editor?.lock(b);
        for(const el of [...inputs,...choices,...controls,save,submit,...panel.querySelectorAll?.('.sd-inline,.sd-board button')||[]])el.disabled=b;
      }
      function update(){
        dirty=changed()||!timed&&declaration().some(Boolean);
        message(changed()?'Unsaved answer changes.':stamp?(timed?'Synced · Will submit at the deadline':'Answers saved privately. AI use choices are sent only on submission.'):
          'Choose how you used AI for each answer before submitting.');
      }
      function lock(){
        if(!active(token))return;
        if(timer)clearTimeout(timer);setBusy(false);
        liveStatus.textContent='Closed · Checking for a submission receipt…';
        if(!compare.querySelector('.wk-reload'))action(compare,'Refresh receipt',()=>load(s)).classList.add('wk-reload');
        if(!dirty)setTimeout(async()=>{
          try{
            const latestData=await api.work(s);
            if(active(token))draw(s,latestData);
          }catch{if(active(token))message('Refresh to check your submission receipt.');}
        },4500);
        message('The deadline has passed. Answers are now read only.');
        for(const b of panel.querySelectorAll('.sd-board button'))b.disabled=true;
      }
      function schedule(){
        if(!window.StudyDesk)return;
        if(timer)clearTimeout(timer);backup();
        if(!changed()&&!inFlight){cleaned();liveStatus.textContent='No unsaved changes';return;}
        if(!blocked){
          liveStatus.textContent='Saving…';
          timer=setTimeout(auto,timed?Math.max(0,Math.min(450,window.StudyDesk.cutoff(s.due)-Date.now()-2500)):750);
        }
      }
      async function auto(){
        if(busy||blocked||inFlight||!active(token)||!changed())return;
        if(closed(s))return lock();
        const snapshot=copy(),declared=declaration();
        if(!timed&&!snapshot.some(x=>x.trim())){
          liveStatus.textContent='Empty answers stay on this device. Your account copy has not changed.';
          return;
        }
        inFlight=api.save(s,n,snapshot,stamp,timed?declared:undefined);
        try{
          const stored=await inFlight;
          if(!active(token))return;
          stamp=stored.stamp;saved=[...stored.answers];savedHelp=declared;
          if(!changed())cleaned();
          if(!busy){
            update();
            if(changed())schedule();
            else liveStatus.textContent='Saved automatically · Not submitted';
          }
        }catch(e){
          if(!active(token))return;
          blocked=e.code==='conflict'||e.status===403;
          liveStatus.textContent='Sync unconfirmed. Keep this page open.';
          message(W.report(e),true);
          if(blocked)await conflict();
        }finally{inFlight=null;if(closed(s))lock();}
      }
      inputs.forEach((el,i)=>{el.oninput=()=>{
        if(closed(s))return lock();
        stats.event(i,'edit');onEdit[i]?.();refreshPreview();update();schedule();
      };});
      if(restore)schedule();
      if(window.StudyDesk){
        const flush=()=>{if(document.hidden&&active(token)&&!closed(s))auto();};
        document.addEventListener('visibilitychange',flush);
        const observer=new MutationObserver(()=>{
          if(!active(token)){observer.disconnect();document.removeEventListener('visibilitychange',flush);}
        });
        observer.observe(app,{childList:true,subtree:true});
      }
      if(timed)window.StudyDesk.watch(liveStatus,window.StudyDesk.cutoff(s.due),lock);
      for(const el of choices)el.onchange=()=>{update();if(timed)schedule();};
      update();
      async function conflict(){
        compare.replaceChildren();
        try{
          const remote=await api.work(s);
          if(!active(token))return;
          const recent=remote.versions.at(-1);
          const box=add(compare,'section','wk-box');
          add(box,'h3','','Account copy · '+(remote.draft?'Private draft V'+remote.draft.version:
            recent?'Submitted V'+recent.version:'No saved work'));
          const answers=remote.draft?.answers||recent?.answers;
          if(answers)answers.forEach((answer,i)=>{
            add(box,'strong','','Q'+(i+1));add(box,'pre','wk-answer',answer||'No answer');
          });
          add(box,'p','wk-sub','Your edits are still above. Copy anything you need before reopening.');
        }catch{if(active(token))message('Could not load the account copy. Keep your edits and check your connection.',true);}
      }
      async function send(final){
        if(!active(token)||busy)return;
        if(closed(s))return lock();
        if(blocked)return conflict();
        const answers=copy(),help=declaration();
        const blank=answers.findIndex(x=>!x.trim());
        if(!answers.some(x=>x.trim())||final&&blank>=0){
          const target=inputs[blank];
          (target.hidden?target.closest('.wk-box').querySelector('.sd-inline,.sd-port'):target).focus();
          message('Write an answer for Q'+(blank+1)+'.',true);return;
        }
        const skeleton=final?tasks.findIndex((task,i)=>task&&window.WeeklyPython.unfinished(task,answers[i])):-1;
        if(skeleton>=0){
          inputs[skeleton].focus();message('Complete the Python starter for Q'+(skeleton+1)+' or save a draft.',true);return;
        }
        if(final&&!W.help(s,help)){
          const i=help.findIndex(h=>!h);
          choices[i].focus();message('Choose the AI use option for Q'+(i+1)+'.',true);return;
        }
        const summary=final&&sharing?stats.snapshot():undefined;
        if(final&&!window.confirm((s.due?'Due '+s.due+' at 23:59 Shanghai.\n':'')+'Submit V'+n+' with your answers and AI use choices'+(sharing?' and learning summary':'')+' to your teacher?'))return;
        setBusy(true);message(final?'Submitting…':'Saving privately…');
        try{
          if(timer)clearTimeout(timer);
          if(inFlight)await inFlight;
          if(!active(token)||blocked||closed(s))return;
          if(!stamp||changed()){
            const stored=await api.save(s,n,answers,stamp,timed?help:undefined);
            if(!active(token))return;
            stamp=stored.stamp;saved=stored.answers;savedHelp=help;
          }
          cleaned();liveStatus.textContent='Saved to your account · Not submitted';
          if(!final){update();return;}
          if(closed(s))return lock();
          const result=await api.submit(s,n,answers,stamp,help,summary);
          if(!active(token))return;
          draw(s,{versions:[...versions,result],draft:null});
          panel.scrollIntoView({block:'start'});
        }catch(e){
          if(!active(token))return;
          message(summary&&e.status===403?'Submission refused. Check that collection is open, or remove the optional summary and try again.':W.report(e),true);
          if(e.code==='conflict')await conflict();
        }finally{if(active(token))setBusy(false);}
      }
      if(versions.length)add(panel,'h2','','Submitted versions');
      history(s,versions,true);
    }
    list();
  }
  return Object.freeze({mount,entry,today,prepareLeave,stop});
})();
;
'use strict';

// Share the exact task specifications used by the in-browser Python checker.
window.G12Week = window.OOPTasks && (() => {
  const limit = 6000;
  function python(id, task) {
    const spec = window.OOPTasks.find(t => t.id === task);
    return {
      id, task, topic:'Python OOP', marks:5, title:spec.title,
      prompt:spec.brief + '\n\n' + spec.requirements.map(s => '• ' + s).join('\n') +
        '\n\nReplace each pass with your code. Submit the complete class.',
      code:spec.example, starter:spec.starter,
    };
  }
  const logic = 'Declarative programming', asm = 'Assembly language';
  const items = [
    python('book', 'constructor'),
    python('log', 'setter'),
    {
      id:'clauses', topic:logic, marks:5, title:'Read the shelf catalogue',
      prompt:[
        'on(Book, Bay) gives the location of a book. open(Bay) means readers can enter that bay. Variables start with a capital letter. Constants and predicates start with a lower-case letter.',
        '(a) State the number of clauses. List the line numbers of the facts and the line number of the rule. [2]',
        '(b) Give the predicate name and the number of arguments on line 1. [1]',
        '(c) Write two facts, one per line. The book dunes is in bay gold. Bay gold is open. [2]',
      ].join('\n\n'),
      code:[
        '1  on(atlas, blue).',
        '2  on(tides, blue).',
        '3  on(orbits, green).',
        '4  open(blue).',
        '5  browse(B) IF on(B, S) AND open(S).',
      ].join('\n'),
      placeholder:'(a) Clause count and line numbers\n(b) Predicate and argument count\n(c) Two facts',
    },
    {
      id:'rules', topic:logic, marks:5, title:'Match books to a reader',
      prompt:[
        'Use only these facts. wants(M, T) gives the topic that member M wants. about(B, T) means book B is about topic T. free(B) means B is available.',
        '(a) Write a rule for offer(M, B). A book must be available and match the member’s topic. Use IF and AND. [2]',
        '(b) Write a goal using offer to find all books you can offer to m1. [1]',
        '(c) Search the facts from top to bottom. List the books returned in order. Explain why tides is not returned. [2]',
      ].join('\n\n'),
      code:[
        'wants(m1, sea).',
        'about(tides, sea).',
        'about(reefs, sea).',
        'about(moon, space).',
        'about(waves, sea).',
        'free(reefs).',
        'free(moon).',
        'free(waves).',
      ].join('\n'),
      placeholder:'(a) Rule\n(b) Goal\n(c) Matches and reason',
    },
    {
      id:'trace', topic:asm, marks:5, title:'Trace the returns counter',
      prompt:[
        'This program counts returned books. All values are denary. M[a] is the value at address a. IX is the index register. ACC is the accumulator.',
        '(a) Record one row immediately after each LDX. Give IX, the address read and ACC. Include the final load. [3]',
        '(b) State the final value of M[210]. Explain why the program does not read address 203. [2]',
      ].join('\n\n'),
      code:[
        'Address      200  201  202  203  210',
        'Start value    4    7    0    9    0',
        '',
        '      LDR #0',
        'NEXT: LDX 200',
        '      CMP #0',
        '      JPE DONE',
        '      ADD 210',
        '      STO 210',
        '      INC IX',
        '      JMP NEXT',
        'DONE: END',
        '',
        'LDR #n   IX ← n',
        'LDX a    ACC ← M[a + IX]',
        'CMP #n   Test ACC = n, keep ACC',
        'JPE L    Jump to L if equal',
        'ADD a    ACC ← ACC + M[a]',
        'STO a    M[a] ← ACC',
        'INC IX   IX ← IX + 1',
        'JMP L    Always jump to L',
        'END      Stop',
      ].join('\n'),
      placeholder:'(a) IX | Address | ACC\n(b) Total and reason',
    },
    {
      id:'program', topic:asm, marks:5, title:'Issue the last copy',
      prompt:[
        'Address 220 holds the number of copies available (0 to 99). Address 221 holds the previous result (0 or 1).',
        'Write an assembly language program for one request.\n• If a copy is available, reduce the value at 220 by one and store 1 at 221.\n• If no copy is available, leave 220 at zero and store 0 at 221.\n• Stop in both cases. [5]',
        'Use only the instructions below. M[a] is the value at address a. ACC is the accumulator. End each label with a colon.',
      ].join('\n\n'),
      code:[
        'LDD a    ACC ← M[a]',
        'LDM #n   ACC ← n',
        'CMP #n   Test ACC = n, keep ACC',
        'JPE L    Jump to L if equal',
        'JMP L    Always jump to L',
        'SUB #n   ACC ← ACC − n',
        'STO a    M[a] ← ACC',
        'END      Stop',
      ].join('\n'),
      placeholder:'One instruction per line',
    },
  ].map(Object.freeze);
  const byId = new Map(items.map(q => [q.id, q]));
  const safeDraft = (id, raw) => byId.has(id) && typeof raw === 'string' &&
    raw.length <= limit && !raw.includes('\0');
  // Editing only the template comments or reindenting the skeleton is not an attempt.
  const skeleton = raw => raw.replace(/#.*/g, '').replace(/\s+/g, '');
  function validate(id, raw) {
    if (!byId.has(id)) return 'Choose a question from this set.';
    if (!safeDraft(id, raw)) return 'Enter up to ' + limit + ' characters of plain text.';
    if (!raw.trim()) return 'Enter an answer first.';
    const {starter} = byId.get(id);
    if (starter && (!skeleton(raw) || skeleton(raw) === skeleton(starter))) {
      return 'Complete the Python starter before submitting.';
    }
    return '';
  }
  return Object.freeze({
    id:'g12-week-1', title:'Library systems', minutes:40, limit,
    total:items.reduce((n, q) => n + q.marks, 0),
    items:Object.freeze(items), safeDraft, validate,
  });
})();
;
'use strict';
// Each library question covers more than one step. A mark identifies a topic
// for another example. It does not identify a particular student error.
window.G12Focus=(()=>{
  const related=new Map([
    ['book',[84,85]],['log',[86]],['clauses',[88]],['rules',[89,90]],
    ['trace',[93,92]],['program',[94]]
  ]);
  const enabled=id=>Number.isInteger(id)&&id>=60&&id<96&&window.GuestRecall.networks?.skills.includes(id);
  const eligible=(record,today)=>{
    const {version,graded,marks,returnedDay}=record||{};
    return Number.isInteger(version)&&version>=1&&version<=10&&graded===version&&
      Number.isInteger(returnedDay)&&returnedDay>=0&&Number.isInteger(today)&&today>returnedDay&&
      today-returnedDay<=7&&marks&&window.G12Week.items.every(q=>
        Number.isInteger(marks[q.id])&&marks[q.id]>=0&&marks[q.id]<=q.marks);
  };
  function pick(record,state,today,ids,due=[]){
    if(!eligible(record,today)||state.chapter!==3||state.days.includes(today)||
        state.sessions.daily?.day===today||ids.length!==3||new Set(ids).size!==3||!ids.every(enabled))return null;
    const {marks,returnedDay}=record;
    const free=id=>enabled(id)&&!due.includes(id)&&state.reviews?.[id]?.due==null;
    const cardSkill=window.GuestNetworks?.links?.get(state.goalCards?.[today]);
    const choices=[];
    for(const [i,q] of window.G12Week.items.entries()){
      if(marks[q.id]===q.marks)continue;
      for(const id of related.get(q.id)||[]){
        if(!free(id)||id===cardSkill||window.GuestRecall.mastered?.(state,id))continue;
        const prior=window.PaperFocus.recall(state,id,returnedDay,today);
        if(!prior||prior.status==='retained')continue;
        // A same-day study log has no time. It may predate the teacher's
        // return, but still counts when avoiding back-to-back repetition.
        if(state.logs?.[today-1]?.some(r=>r?.id===id))continue;
        if(prior.status==='independent'&&today-prior.day<3)continue;
        choices.push({id,number:i+1,mark:marks[q.id],last:prior.day||0,tries:state.tries?.[id]||0});
      }
    }
    // Start with an unvisited concept and the largest gap. Leave scheduled
    // items intact. When replacing one item keep a Paper 3 question too.
    choices.sort((a,b)=>a.last-b.last||a.mark-b.mark||a.tries-b.tries);
    for(const {id,number} of choices){
      let slot=ids.indexOf(id);
      if(slot<0){
        const sameTopic=other=>Math.floor(other/4)===Math.floor(id/4);
        if(ids.some(other=>sameTopic(other)&&!free(other)))continue;
        slot=ids.findIndex(other=>sameTopic(other)&&free(other));
        if(slot<0)slot=ids.findIndex(other=>other>=84&&free(other));
        if(slot<0&&ids.filter(other=>other<84).length>1)slot=ids.findLastIndex(free);
        if(slot<0)continue;
      }
      return {id,slot,number};
    }
    return null;
  }
  // Daily three pins an example when it chooses a homework follow-up.
  // Recheck the latest return on resume without storing a grade or a tag.
  function resume(record,round,today){
    if(!eligible(record,today)||round?.day!==today||!round.ids.every(enabled))return null;
    for(const [i,q] of window.G12Week.items.entries()){
      if(record.marks[q.id]===q.marks)continue;
      const id=related.get(q.id)?.find(id=>round.ids.includes(id)&&!round.scheduled?.includes(id)&&
        Number.isInteger(round.variants?.[id]));
      if(id!=null)return {id,number:i+1,returnedDay:record.returnedDay};
    }
    return null;
  }
  function recent(record,q,state,today){
    if(!eligible(record,today)||record.marks[q.id]>=q.marks)return null;
    return (related.get(q.id)||[]).map(id=>({id,report:window.PaperFocus.recall(state,id,record.returnedDay,today)}))
      .filter(row=>row.report?.day).sort((a,b)=>b.report.day-a.report.day)[0]?.id??null;
  }
  // Both the public example link and private practice use these stable IDs.
  // The teacher bundle needs only the mapping, never a learner profile.
  return Object.freeze({pick,resume,recent,related:id=>[...(related.get(id)||[])]});
})();
;
'use strict';

// The Week 1 editor holds both prose and code. Check only Q3(c) or Q4(a,b).
// All diagnostics are fixed text. No student expression is evaluated.
window.G12Logic=(()=>{
  const limited=(title,hint)=>({status:'limited',title,hint});
  const review=(line,title,hint,concept)=>({status:'review',title,hint,line,concept});
  const pass=(title,hint)=>({status:'pass',title,hint});
  const variable=name=>/^[A-Z]/.test(name);
  const identifier=word=>typeof word==='string'&&/^[a-zA-Z]\w*$/.test(word);
  const scope=facts=>facts?
    limited('Check part (c)','Put the two new facts under (c), one per line. Keep your explanations in (a) and (b).'):
    limited('Check the rule and goal','Label the rule (a) and the goal (b). Put your matches and explanation under (c).');

  function tokens(raw,facts){
    const lines=[];
    let part='';
    for(const [i,line] of raw.split(/\r\n?|\n/).entries()){
      if(!line.trim()||/^\s*\x60{3}/.test(line))continue;
      // Split inline labels only at clear boundaries. A unary argument
      // such as the B in free(B) must never start a new part.
      const text=line.replace(/\/\/.*|[%#].*$/,'').replace(/\x60/g,'');
      for(let piece of text.split(/(?<=[.)])\s+(?=\([A-Ca-c]\)|[A-Ca-c][.):])| (?=\([abc]\) [a-z]\w*\s*\()/)){
        piece=piece.trim().replace(/^[-*•]\s*/,'').replace(/^(?:\(\d+\)|(?:Q\s*)?\d+[.):\-]?)\s*/i,'');
        const tag=/^(?:part\s*)?(?:\(([abc])\)|([abc])[.):])\s*[-:]?\s*/i.exec(piece);
        if(tag){
          part=(tag[1]||tag[2]).toLowerCase();
          piece=piece.slice(tag[0].length).replace(/^(?:\(\d+\)|\d+[.):])\s*/,'');
        }
        piece=piece.replace(/^(?:facts?\s*\d*|goal|rule|query)\s*[:=\-]\s*/i,'').trim();
        if(piece)lines.push({piece,part,line:i+1});
      }
    }
    const tagged=lines.some(row=>row.part);
    const result=[];
    let depth=0;
    for(const {piece,part,line} of lines){
      if(facts?tagged&&part!=='c':part==='c')continue;
      const explicit=facts?part==='c':part==='a'||part==='b';
      if(!depth&&!/^(?:[a-z]\w*\s*\(|(?:if|and|or|on|open|offer|about|free|wants)\b|[?,:(.)])/i.test(piece)){
        if(explicit)return [];
        continue;
      }
      for(const value of piece.match(/[A-Za-z0-9_]+|\?-|\S/g)){
        result.push({value,part,line});
        if(value==='(')depth++;
        if(value===')')depth--;
      }
    }
    return result;
  }

  // Parse flat predicate applications. Stop at an ambiguous fragment so
  // that a well-formed prefix alone cannot pass the check.
  function read(stream,facts){
    let i=0;
    const at=()=>stream[i]?.value;
    function take(word){
      if(at()?.toUpperCase()!==word)return false;
      i++;return true;
    }
    const syntax=line=>review(line,'Check the arguments','Use parentheses around the arguments and commas between them. Check for a missing closing parenthesis.');
    function atom(){
      const name=stream[i++];
      if(!identifier(name?.value))return scope(facts);
      if(!take('('))return syntax(name.line);
      const args=[];
      while(identifier(at())){
        args.push(stream[i++]);
        if(!take(','))break;
        if(!identifier(at()))return syntax(name.line);
      }
      if(!take(')'))return syntax(name.line);
      return {name:name.value,args,line:name.line,part:name.part};
    }
    const clauses=[];
    while(i<stream.length){
      const query=take('?-')||take('?');
      const head=atom();
      if(head.status)return head;
      const body=[];
      if(take('IF')){
        if(facts||query)return review(head.line,'Check the clause type','Use a direct statement here. IF introduces a rule with conditions.');
        do{
          const condition=atom();
          if(condition.status)return condition;
          body.push(condition);
        }while(take('AND'));
      }
      if(facts&&query)return review(head.line,'Write a fact','A fact states what holds. Remove the query marker.');
      const end=take('.')||(!facts&&!body.length&&take('?'));
      if(i<stream.length){
        const next=stream[i];
        if(/^(?:IF|AND|OR|,|:|;|wants|about|free)$/i.test(next.value))return facts?
          review(next.line,'Separate the facts','Write each fact as its own clause ending in a full stop.'):
          review(next.line,'Check the connectors','Use IF after the rule head and AND between required conditions.');
        if(!end&&next.line===stream[i-1].line&&next.part===head.part)return scope(facts);
      }
      clauses.push({...head,body});
      if(clauses.length>2)return scope(facts);
    }
    return clauses;
  }

  function checkFacts(clauses){
    const seen=new Set();
    for(const {line,name,args} of clauses){
      if(!['on','open'].includes(name))return review(line,'Check the predicate','Use a predicate already in the catalogue. Check its spelling and lowercase initial.');
      if(seen.has(name))return review(line,'Check the second fact','One fact places a book in a bay. The other states that readers can enter the bay.');
      seen.add(name);
      if(args.length!==(name==='on'?2:1))return review(line,'Count the arguments','Compare the number of arguments with the same predicate in the numbered facts.');
      const upper=args.find(t=>variable(t.value));
      if(upper)return review(upper.line,'Use constants in a fact','An uppercase initial marks a variable. These facts describe a particular book and bay.');
      if(name==='on'&&args[0].value!=='dunes')return review(args[0].line,'Check the book','The first argument identifies the book. Use the name from part (c).');
      if(args.at(-1).value!=='gold')return review(args.at(-1).line,'Check the bay','Both facts need the same bay named in part (c).');
    }
    if(clauses.length!==2)return scope(true);
    return pass('Both facts match','This checks part (c) only. Remember the line numbers and predicate details in (a) and (b).');
  }

  function checkRule(clauses){
    const [head,goal]=clauses;
    if(!head||head.part==='b'||clauses.length===1&&!head.body.length&&!head.part)return scope(false);
    if(head.name!=='offer'||head.args.length!==2)return review(head.line,'Check the rule head','Use the requested predicate with two arguments in member, book order.');
    if(!head.body.length)return review(head.line,'Add the rule conditions','A rule needs IF after its head and a set of conditions.');
    const [member,book]=head.args.map(arg=>arg.value);
    if(member===book||!variable(member)||!variable(book))return review(head.line,'Keep the rule general','Use distinct variables for the member and book. Variables start with uppercase letters.');
    const seen=new Set();
    let topic;
    for(const {line,name,args,part} of head.body){
      if(part==='b')return scope(false);
      if(!['wants','about','free'].includes(name))return review(line,'Check the condition','Use a predicate from the given facts. Keep its spelling and lowercase initial.');
      if(seen.has(name))return limited('Repeated condition','The quick check supports one condition per predicate. Check whether the repetition is necessary.');
      seen.add(name);
      if(args.length!==(name==='free'?1:2))return review(line,'Count the arguments','Compare the arguments of this condition with the corresponding facts.');
      if(args[0].value!==(name==='wants'?member:book))return review(args[0].line,'Follow the variable',name==='wants'?
        'Use the member from the rule head when you look up the preferred topic.':
        'Follow the book variable from the rule head through the topic and availability checks.');
      if(name!=='free'){
        const {value,line:where}=args[1];
        if(!variable(value)||value===member||value===book)return review(where,'Keep the topic separate','Use a topic variable distinct from both the member and the book.');
        if(topic&&value!==topic)return review(where,'Link the topics','The reader’s preference and the book’s topic must agree. Check that both conditions share one topic variable.','join');
        topic=value;
      }
    }
    if(seen.size!==3)return review(head.line,'Look for a missing condition',seen.has('free')?
      'How does the rule connect the reader’s preference to the topic of a particular book?':
      'A book can match the topic but be unavailable. Which fact tests availability?');
    if(!goal)return limited('Add the goal','Include a separate query for part (b) after your rule.');
    if(goal.body.length||goal.name!=='offer'||goal.args.length!==2)return review(goal.line,'Check the goal','Query the rule with two arguments. Keep the conditions in the rule itself.','goal');
    if(goal.args[0].value!=='m1'||!variable(goal.args[1].value))return review(goal.line,'Check the goal arguments','Fix the member named in part (b) and leave the book as a variable with an uppercase initial.','goal');
    return pass('Rule and goal match','This checks (a) and (b) only. Trace the matches in order and explain the excluded book in (c).');
  }

  function check(id,raw){
    const facts=id==='clauses';
    if((!facts&&id!=='rules')||typeof raw!=='string'||raw.length>6000||raw.includes('\0'))return limited('No check available','Use a plain text answer for this logic question.');
    const clauses=read(tokens(raw,facts),facts);
    if(clauses.status)return clauses;
    return facts?checkFacts(clauses):checkRule(clauses);
  }
  return Object.freeze({check});
})();
;
'use strict';
// Q5 is a supplied program. Recreate its loads from the published table,
// without a second copy of the correct rows or a mark scheme in the client.
window.G12Trace=(()=>{
  function counter(code){
    const [table,body]=code.split('\n\n');
    const lines=table?.split('\n');
    if(!body||lines.length!==2||!lines[0].startsWith('Address ')||!lines[1].startsWith('Start value '))return null;
    const addresses=lines[0].trim().split(/\s+/).slice(1).map(Number);
    const values=lines[1].trim().split(/\s+/).slice(2).map(Number);
    const memory=new Map(addresses.map((a,i)=>[a,values[i]]));
    const match=body.trim().replace(/\s+/g,' ').match(
      /^LDR #(\d+) NEXT: LDX (\d+) CMP #(\d+) JPE DONE ADD (\d+) STO \4 INC IX JMP NEXT DONE: END$/);
    if(!match||!addresses.length||values.length!==addresses.length||memory.size!==addresses.length||
      ![...addresses,...values].every(Number.isSafeInteger))return null;
    const [first,base,stop,sum]=match.slice(1).map(Number),loads=[];
    if(!memory.has(sum))return null;
    for(let ix=first;loads.length<memory.size;ix++){
      const address=base+ix;
      if(!memory.has(address))break;
      const acc=memory.get(address);
      loads.push([ix,address,acc]);
      if(acc===stop)return {loads,sum,total:memory.get(sum)};
      memory.set(sum,memory.get(sum)+acc);
    }
    return null;
  }

  const limited=(hint,line)=>({status:'limited',title:'Check the trace format',hint,line});
  const review=(title,hint,line,concept)=>({status:'review',title,hint,line,concept});
  const columns=['IX','address','ACC'];
  const hints=[
    'Start with the value loaded by LDR. Count only INC instructions that ran before this load.',
    'Add the current IX to the base address in LDX. Write the address here, then look up its value.',
    'Read the value stored at this address. Record ACC immediately after LDX, before ADD.'
  ];
  function row(text){
    const value=text.replace(/^(?:load\s*\d+[:.)]|\d+[.)])\s*/i,'')
      .replace(/^\s*\|/,'').replace(/\|\s*$/,'').trim();
    const parts=value.split(/\s*[|,;]\s*|\s+/);
    if(parts.length===3&&parts.every(x=>/^[+-]?\d{1,9}$/.test(x)))return parts.map(Number);
    const labelled=value.match(/^IX\s*[:=]\s*([+-]?\d{1,9})[\s,;|]+(?:address|addr)\s*[:=]\s*([+-]?\d{1,9})[\s,;|]+ACC\s*[:=]\s*([+-]?\d{1,9})$/i);
    return labelled?labelled.slice(1).map(Number):null;
  }
  function check(raw,code){
    if(typeof raw!=='string'||raw.length>6000||!raw.trim())return limited('Enter your trace first. Use one line per LDX in the order IX, address, ACC.');
    const model=typeof code==='string'&&counter(code);
    if(!model)return {status:'limited',title:'Trace check unavailable',hint:'You can still submit your work for teacher review.'};
    const rows=[];
    let inTotal=false,total=null,totalLine;
    for(const [i,original] of raw.split(/\r?\n/).entries()){
      const line=i+1;
      let text=original.trim();
      const label=text.match(/^(?:\(([ab])\)|([ab])[.)])\s*:?\s*/i);
      if(label){
        if((label[1]||label[2]).toLowerCase()==='b')inTotal=true;
        text=text.slice(label[0].length);
      }
      if(!text)continue;
      if(!inTotal&&/^(?:the\s+)?(?:final\s+|total\b|M\s*\[)/i.test(text))inTotal=true;
      if(inTotal){
        // A reason can contain addresses and other numbers. Recognise only
        // a separate value or an explicit assignment at the start of a line.
        const value=text.replace(/^(?:the\s+)?(?:final\s+)?value\s+(?:of|at)\s+(?=M\s*\[)/i,'');
        const m=value.match(/^(?:(?:the\s+)?(?:final\s+)?(?:total|value|M\s*\[\s*(\d+)\s*\])\s*(?:is\b|=|:|←)?\s*)?([+-]?\d{1,9})(?:[.,;]?$|[.,;]?\s+[A-Za-z])/i);
        if(!m)continue;
        if(/\b(?:or|plus|minus|and)\s+[+-]?\d+\b/i.test(value))return limited('Put one final total on its own line, then add your explanation below it.',line);
        if(m[1]!==undefined&&Number(m[1])!==model.sum)return review('Check the final address','Use the location written by STO for your total.',line);
        if(total!==null)return limited('Give one final total on its own line, followed by your reason.',line);
        total=Number(m[2]);totalLine=line;
        continue;
      }
      if(/^\|?\s*IX[\s,|;]+(?:addr(?:ess)?(?:\s+read)?)[\s,|;]+ACC\s*\|?$/i.test(text)||/^[\s:|-]+$/.test(text))continue;
      const values=row(text);
      if(!values)return limited('Write three numbers on each load line in the order IX | Address | ACC. Start the total with (b).',line);
      rows.push({values,line});
    }
    if(!rows.length)return limited('Write a separate row for each LDX, with three numbers in the order IX | Address | ACC.');
    for(const [i,{line,values}] of rows.entries()){
      const expected=model.loads[i];
      if(!expected)return review('Check the extra load','Look at CMP and JPE after your previous row. Does execution reach LDX again?',line,'sentinel');
      const j=expected.findIndex((v,k)=>v!==values[k]);
      if(j!==-1)return review('Load '+(i+1)+' · Check '+columns[j],hints[j],line);
    }
    if(rows.length<model.loads.length)return review('Follow the next instruction','Trace CMP and JPE after your last row. Include the load that sends execution to DONE.',rows.at(-1).line,'sentinel');
    if(total===null)return {status:'limited',title:'Load rows match',hint:'Add a line starting with (b) and the final total, then explain why the loop stops.'};
    if(total!==model.total)return review('Recheck the running total','Your loads match. Follow ADD and STO only on passes that reach them. Keep the stored total separate from ACC.',totalLine,'sum');
    return {status:'pass',title:'Load rows and total match',hint:'Finish part (b) by explaining how the comparison and jump affect the next address. Your teacher reviews the explanation.'};
  }
  return Object.freeze({check});
})();
;
'use strict';

// A small interpreter for the instruction table in Library systems Q6.
// Only CMP sets the equality flag. No initial ACC, flag or scratch memory
// is assumed. Use denary integers without inventing a machine word size.
window.G12Assembly=(()=>{
  const maxSteps=4096,visible=40;
  const opcodes=new Set(['LDD','LDM','CMP','JPE','JMP','SUB','STO','END']);
  const name=/^[A-Za-z_][A-Za-z_0-9]*$/;
  const issue=(title,hint,line,status='review')=>({status,title,hint,...(line?{line}:{})});
  const limited=(title,hint,line)=>issue(title,hint,line,'limited');
  const tooLarge=line=>limited('Number outside the simulator range',
    'Use smaller whole numbers so the simulator can calculate every step exactly.',line);

  function parse(raw){
    if(typeof raw!=='string'||raw.length>6000||raw.includes('\0')){
      return limited('Cannot read this program','Use up to 6,000 characters of plain text.');
    }
    const code=[],labels=new Map();
    const lines=raw.split(/\r\n?|\n/);
    for(let i=0;i<lines.length;i++){
      const line=i+1;
      let text=lines[i].split(/;|\/\//,1)[0].trim();
      if(!text)continue;
      if(text.includes(':')){
        const colon=text.indexOf(':'),label=text.slice(0,colon).trim().toUpperCase();
        if(/^(JPE|JMP)\s/.test(label))return issue('Check the jump destination','Use a colon only where the label is defined. Remove it from the jump instruction.',line);
        if(!name.test(label))return issue('Check the label','Start a label with a letter or underscore and put a colon after its name.',line);
        if(labels.has(label))return issue('Repeated label','Give each destination a different name. The simulator ignores capitalisation.',line);
        labels.set(label,{at:code.length,line});
        text=text.slice(colon+1).trim();
        if(!text)continue;
      }
      const op=text.split(/\s/,1)[0].toUpperCase();
      const arg=text.slice(op.length).trim();
      const row={op,line};
      if(!opcodes.has(op)){
        if(opcodes.has(arg.split(/\s/,1)[0].toUpperCase())){
          return issue('Check the label','Put a colon after a label and before its instruction.',line);
        }
        return issue('Unknown instruction','Use one of the eight instructions in the table. Put one instruction on each line.',line);
      }
      if(op==='END'){
        if(arg)return issue('Unexpected operand','END takes no operand. Put the next instruction on a new line.',line);
      }else if(op==='JMP'||op==='JPE'){
        if(!name.test(arg))return issue('Check the jump destination','Use a label name after '+op+'. Include the colon only where you define the label.',line);
        row.label=arg.toUpperCase();
      }else{
        const direct=op==='LDD'||op==='STO';
        if(direct&&!/^\d+$/.test(arg)){
          return issue('Check the address',op+' needs a denary address. Use a plain number without # or brackets.',line);
        }
        if(!direct&&!/^#\s*[+-]?\d+$/.test(arg)){
          return issue('Check the immediate value',op+' takes # followed by a whole number. This operand is a value, not a memory address.',line);
        }
        row.n=Number(direct?arg:arg.slice(1));
        if(!Number.isSafeInteger(row.n))return tooLarge(line);
      }
      row.text=op+(row.label?' '+row.label:row.n===undefined?'':' '+(op==='LDD'||op==='STO'?'':'#')+row.n);
      code.push(row);
    }
    if(!code.length)return limited('No instructions yet','Write one instruction per line, then run the check.');
    for(const row of code){
      if(!row.label)continue;
      const target=labels.get(row.label);
      if(!target)return issue('Unknown jump destination','Check the spelling of the target label and define it with a colon.',row.line);
      if(target.at===code.length)return issue('Empty destination','Add an instruction at this destination. A label on its own cannot stop execution.',target.line);
      row.to=target.at;
    }
    return {code};
  }

  function verdict(sample,lastStore,end){
    const {stock,actualStock,expectedStock,actualResult,expectedResult}=sample;
    if(actualStock!==expectedStock){
      return issue('Check the saved stock',!lastStore[0]?
        'The program reached END without writing the new stock. What value is still in memory?' :
        stock===0?'Trace the path taken when the stock starts at zero. Which instruction changes the stock?' :
        'Compare ACC before and after the stock update. Check the value stored at address 220.',lastStore[0]||end);
    }
    if(actualResult!==expectedResult){
      return issue('Check the request result',!lastStore[1]?
        'This path leaves the previous result at address 221. Check which instruction should update it.' :
        'Check ACC when you write the result. It should describe this request even when the remaining stock is zero.',lastStore[1]||end);
    }
    return {status:'pass',title:'This case passed',hint:'Other starting values may take different paths.'};
  }

  function execute(code,stock,previous,trace){
    const mem=new Map([[220,stock],[221,previous]]),lastStore=[];
    let pc=0,acc=null,equal=null,count=0;
    const history=[];
    function finish(result){
      if(!trace)return result;
      if(!result.example)result.detail='Starting stock '+stock+' · Previous result '+previous;
      if(count>visible){
        result.detail=(result.detail?result.detail+'. ':'')+'Showing the last '+visible+' of '+count+' instructions.';
        const split=count%visible;
        result.steps=history.slice(split).concat(history.slice(0,split));
      }else if(count)result.steps=history;
      return result;
    }
    while(count<maxSteps){
      const row=code[pc];
      if(!row)return finish(issue('Missing stop','Execution ran off the end. Check how this path reaches END.',code.at(-1).line));
      const {op,n,line}=row;
      let next=pc+1;
      if(acc===null&&(op==='CMP'||op==='STO'||op==='SUB')){
        return finish(issue('ACC has no value yet','Check which instruction loads ACC before this '+op+'. Its starting value is unspecified.',line));
      }
      switch(op){
        case 'LDD':
          if(!mem.has(n))return finish(issue('Uninitialised address','Only 220 and 221 have starting values. Store a value before reading another address.',line));
          acc=mem.get(n);
          break;
        case 'LDM': acc=n;break;
        case 'CMP': equal=acc===n;break;
        case 'JPE':
          if(equal===null)return finish(issue('Missing comparison','JPE uses the result of a comparison. Trace this path back to a CMP.',line));
          if(equal)next=row.to;
          break;
        case 'JMP': next=row.to;break;
        case 'SUB':
          acc-=n;
          if(!Number.isSafeInteger(acc))return finish(tooLarge(line));
          break;
        case 'STO':
          mem.set(n,acc);
          if(n===220||n===221)lastStore[n-220]=line;
          break;
      }
      if(trace){
        const step={line,op:row.text,acc,stock:mem.get(220),result:mem.get(221)};
        if(op==='CMP')step.comparison=equal;
        if(op==='JMP'||op==='JPE')step.jump=op==='JMP'||equal?code[next].line:null;
        history[count%visible]=step;
      }
      count++;
      if(op==='END'){
        const example={stock,previous,actualStock:mem.get(220),actualResult:mem.get(221),
          expectedStock:Math.max(0,stock-1),expectedResult:Number(stock>0)};
        return finish({...verdict(example,lastStore,line),example});
      }
      if(next===pc)return finish(issue('Jump to the same instruction','This jump repeats without changing any value. Check the destination label.',line));
      pc=next;
    }
    return finish(limited('Instruction limit reached','No END was reached in '+maxSteps+' steps. Check whether the loop can exit.',code[pc]?.line));
  }

  function run(raw,stock,previous){
    if(!Number.isInteger(stock)||stock<0||stock>99||![0,1].includes(previous)){
      return limited('Check the starting values','Use a stock of 0 to 99 and a previous result of 0 or 1.');
    }
    const parsed=parse(raw);
    return parsed.code?execute(parsed.code,stock,previous,true):parsed;
  }

  function check(raw){
    const parsed=parse(raw);
    if(!parsed.code)return parsed;
    // Prioritise the last copy, a stale success and the upper boundary.
    // Save one diagnostic trace only. All runs start with fresh memory.
    const cases=[1,0,99];
    for(let stock=2;stock<99;stock++)cases.push(stock);
    let example;
    for(const stock of cases){
      for(const previous of stock===0?[1,0]:[0,1]){
        const result=execute(parsed.code,stock,previous,!example);
        if(result.status!=='pass')return !example?result:execute(parsed.code,stock,previous,true);
        example??=result;
      }
    }
    return {...example,title:'All 200 cases passed',
      hint:'Both previous results were checked for every stock from 0 to 99. Your teacher awards the marks.'};
  }
  return Object.freeze({check,run});
})();
;
'use strict';
// Structured fields are a view of the usual answer string. A draft from an
// older client stays in text mode unless every character can round-trip.
window.HomeworkParts=(()=>{
  const fields={clauses:3,rules:3,trace:2};
  const letters='abc';
  const numbered=(part,text)=>'('+letters[part]+') '+text;
  function encode(id,values){
    const parts=values.slice();
    if(id==='trace'){
      const [rows,total,reason]=values;
      parts.splice(0,3,rows.filter(row=>row.some(x=>x.trim())).map(row=>row.join(' | ')).join('\n'),
        total.trim()||reason.trim()?total+'\n'+reason:'');
    }
    return parts.map((value,i)=>value.trim()?numbered(i,value):'').filter(Boolean).join('\n');
  }
  function decode(id,raw){
    if(!Object.hasOwn(fields,id))return null;
    let values=Array(fields[id]).fill('');
    if(raw){
      for(const part of raw.split(/\n(?=\([abc]\) )/)){
        const i=letters.indexOf(part[1]);
        if(i<0||i>=values.length||!part.startsWith(numbered(i,'')))return null;
        values[i]=part.slice(4);
      }
    }
    if(id==='trace'){
      const [a,b]=values,lines=b.split('\n');
      const rows=a?a.split('\n').map(line=>line.split(' | ')):[['','','']];
      if(rows.length>100||rows.some(row=>row.length!==3))return null;
      values=[rows,lines.shift(),lines.join('\n')];
    }
    return encode(id,values)===raw?values:null;
  }
  // Highlight omissions without changing the rules for accepting a submission.
  function missing(id,raw){
    const values=decode(id,raw);
    if(!values)return [];
    if(id==='trace'){
      const [rows,total,why]=values,empty=[];
      if(rows.some(row=>row.some(cell=>!cell.trim())))empty.push('(a)');
      if(!total.trim()||!why.trim())empty.push('(b)');
      return empty;
    }
    return values.flatMap((v,i)=>v.trim()?[]:['('+letters[i]+')']);
  }
  return Object.freeze({encode,decode,missing});
})();
;
'use strict';
// Reading positions and answer formats for the eight reviewed Week 1 scans.
// Never store the scans or a second draft. PaperPack still owns the original
// one-string-per-question format, save guards, conflicts and submissions.
window.PaperParts=(()=>{
  const layouts={
    '9618_s24_13_q1':[1429,1756,[
      ['(a)',4,0,'Four blanks in order',2],
      ['(b)',1,345,'Hexadecimal'],
      ['(c)',1,530,'Meaning of overflow',2],
      ['(d)(i)',1,714,'Bits for ASCII, extended ASCII and Unicode'],
      ['(d)(ii)',2,1215,'How the word is represented',2]
    ]],
    '9618_w22_13_q9':[1325,984,[
      ['(a)(i)',1,0,'Hexadecimal'],
      ['(a)(ii)',1,337,'Denary'],
      ['(b)',2,640,'Two benefits of BCD',3]
    ]],
    '9618_w23_12_q3':[1325,1593,[
      ['(a)',1,0,'One difference between the units',2],
      ['(b)(i)',1,193,'12-bit two’s complement'],
      ['(b)(ii)',1,478,'BCD to denary'],
      ['(b)(iii)',1,818,'Unsigned binary to denary'],
      ['(c)',2,1127,'Application and justification',2]
    ]],
    '9618_s25_12_q2':[1429,1738,[
      ['(a)',2,0,'12-bit binary and hexadecimal',2],
      ['(b)(i)',1,305,'Denary'],
      ['(b)(ii)',2,523,'Smallest and largest 8-bit patterns',2],
      ['(c)',2,855,'Application and justification',2]
    ]],
    '9618_s22_11_q1':[1325,1306,[
      ['(a)',1,0,'Difference between the units'],
      ['(b)',1,238,'Working and 8-bit answer',2],
      ['(c)',2,499,'Working and hexadecimal answer',3],
      ['(d)',1,916,'Unsigned binary sum']
    ]],
    '9618_s23_12_q4':[1325,1320,[
      ['(a)',1,0,'Number of distinct values'],
      ['(b)',2,229,'One’s complement · working and answer',3],
      ['(c)',2,650,'Denary · working and answer',3],
      ['(d)',1,1150,'Result of the logical shift']
    ]],
    '9618_s26_13_q6':[1429,3138,[
      ['(a)',4,0,'Match the boxes','match'],
      ['(b)',2,1375,'Binary addition · show all working',3],
      ['(c)',1,1764,'Denary'],
      ['(d)',1,1983,'Choose one box from the top','choice']
    ]],
    '9618_w25_11_q1':[1429,3494,[
      ['(a)(i)',1,0,'Hexadecimal'],
      ['(a)(ii)',1,310,'BCD'],
      ['(a)(iii)',2,560,'Working and denary answer',3],
      ['(b)(i)',1,1750,'8-bit addition'],
      ['(b)(ii)',2,2284,'Name and describe the error',2]
    ]]
  };
  function layout(item){
    const spec=layouts[item.id];
    if(!spec||spec[0]!==item.width||spec[1]!==item.height||
        spec[2].reduce((sum,p)=>sum+p[1],0)!==item.marks)return null;
    return spec[2];
  }
  function encode(parts,values){
    return parts.map(([tag],i)=>values[i].trim()?tag+' '+values[i]:'').filter(Boolean).join('\n');
  }
  const rowPattern=/^L([1-4]) -> R[1-6](, R[1-6])*$/;
  function matches(text){
    if(!text)return [];
    const rows=text.split('\n');
    if(rows.length>4||!rows.every(row=>rowPattern.test(row))||
        new Set(rows.map(row=>row[1])).size!==rows.length)return null;
    const keys=rows.flatMap(row=>row.slice(6).split(', ').map(r=>row.slice(0,2)+r));
    return keys.join()===Array.from(new Set(keys)).sort().join()?keys:null;
  }
  function decode(parts,raw){
    const values=parts.map(()=>'');
    // Only split a previous answer if it reassembles byte for byte.
    if(raw)for(const line of raw.split(/\n(?=\([a-d]\))/)){
      const i=parts.findIndex(([tag])=>line.startsWith(tag+' '));
      if(i<0)return null;
      values[i]=line.slice(parts[i][0].length+1);
      if(parts[i][4]==='match'&&!matches(values[i]))return null;
      if(parts[i][4]==='choice'&&!/^Box [1-4] from the top$/.test(values[i]))return null;
    }
    return encode(parts,values)===raw?values:null;
  }
  function missing(item,raw){
    const parts=layout(item),values=parts&&decode(parts,raw);
    if(!values||!raw.trim())return [];
    return parts.flatMap(([tag,,,,kind],i)=>
      !values[i].trim()||(kind==='match'&&values[i].split('\n').length<4)?[tag]:[]);
  }

  // The letters indicate positions, not correctness. Position markers sit
  // outside the printed boxes and move with the paper when zooming.
  function markers(frame,canvas,add){
    const layer=add(frame,'div','hw-scan-keys');
    layer.setAttribute('aria-hidden','true');
    const place=(prefix,x,ys)=>ys.forEach((y,i)=>{
      const tag=add(layer,'span','',prefix+(i+1));
      tag.style.left=x/1429*100+'%';
      tag.style.top=y/3138*100+'%';
    });
    place('L',129,[328,454,581,708]);
    place('R',770,[201,328,454,581,707,833]);
    place('',186,[2119,2177,2236,2295]);
    layer.style.width=canvas.style.width;
  }
  function matrix(host,text,add){
    const selected=matches(text);
    add(host,'p','pp-note','For each left box, select all matching right boxes. Both lists run from top to bottom.');
    const table=add(host,'table','hw-match');
    table.setAttribute('aria-label','Match left and right boxes');
    const titles=add(add(table,'thead'),'tr');
    add(titles,'td','','');
    for(let j=1;j<=6;j++)add(titles,'th','','R'+j).scope='col';
    const body=add(table,'tbody'),inputs=[];
    for(let i=1;i<=4;i++){
      const tr=add(body,'tr');
      add(tr,'th','','L'+i).scope='row';
      const cells=[];
      for(let j=1;j<=6;j++){
        const box=add(add(add(tr,'td'),'label'),'input');
        box.type='checkbox';box.checked=selected.includes('L'+i+'R'+j);
        box.setAttribute('aria-label','L'+i+' to R'+j);
        cells.push(box);
      }
      inputs.push(cells);
    }
    return ()=>inputs.map((row,i)=>{
      const chosen=row.flatMap((box,j)=>box.checked?['R'+(j+1)]:[]);
      return chosen.length?'L'+(i+1)+' -> '+chosen.join(', '):'';
    }).filter(Boolean).join('\n');
  }
  function choice(host,text,add,button){
    const row=add(host,'div','hw-choice');
    for(let i=1;i<=4;i++){
      const label=add(row,'label'),radio=add(label,'input');
      radio.type='radio';radio.name='paper-choice';radio.value='Box '+i+' from the top';
      radio.checked=radio.value===text;
      add(label,'span','','Box '+i);
    }
    button(row,'pp-link','Clear choice',()=>{
      const selected=row.querySelector('input:checked');
      if(!selected)return;
      selected.checked=false;
      selected.dispatchEvent(new Event('input',{bubbles:true}));
    });
    return ()=>row.querySelector('input:checked')?.value||'';
  }
  function mount({item,area,add,button,toolsRow,frame}){
    const parts=layout(item);
    if(!parts)return;
    const canvas=frame.querySelector('canvas');
    const label=area.closest('.pp-response').querySelector('.pp-answer-line label');
    const jump=add(frame.parentNode,'div','hw-jump');
    frame.before(jump);
    add(jump,'span','',item.height>3000?'Two pages':'View part');
    function reveal(i){
      const y=parts[i][2];
      frame.scrollTop=canvas.clientHeight*y/item.height;
      frame.scrollLeft=0;
    }
    for(const [i,[tag]] of parts.entries()){
      const link=button(jump,'',tag,()=>{
        reveal(i);
        frame.focus({preventScroll:true});
        frame.scrollIntoView({block:'nearest'});
      });
      link.setAttribute('aria-label','View part '+tag);
    }
    if(parts[0][4]==='match')markers(frame,canvas,add);
    const box=add(area.parentNode,'fieldset','hw-paper-parts');
    box.setAttribute('aria-label','Answer by part');
    const top=add(area.parentNode,'div','hw-paper-mode');
    toolsRow.before(top);
    area.after(box);
    const hint=add(top,'small','pp-note');
    const toggle=button(top,'hw-toggle','',()=>{
      if(box.hidden)build();
      else plain();
    });
    function plain(){
      box.hidden=true;area.hidden=toolsRow.hidden=false;
      label.htmlFor=area.id;
      toggle.textContent='By part';
      toggle.hidden=!decode(parts,area.value);
      hint.textContent=toggle.hidden?'Original text layout preserved.':'Label each part on a new line.';
    }
    area.addEventListener('input',()=>{if(box.hidden)plain();});
    function build(){
      const values=decode(parts,area.value);
      if(!values)return plain();
      box.replaceChildren();
      box.hidden=toggle.hidden=false;area.hidden=toolsRow.hidden=true;
      toggle.textContent='Plain text';
      hint.textContent='Answer each part below.';
      const readers=parts.map(([tag,points,,name,kind],i)=>{
        const group=add(box,'div','hw-paper-group');
        const title=add(group,'div','hw-paper-label');
        add(title,'strong','',tag);
        add(title,'span','',name);
        add(title,'small','',points+(points===1?' mark':' marks'));
        group.addEventListener('focusin',()=>reveal(i));
        if(kind==='match')return matrix(group,values[i],add);
        if(kind==='choice')return choice(group,values[i],add,button);
        const field=add(group,'textarea');
        field.rows=kind||1;field.value=values[i];
        field.autocomplete='off';field.autocapitalize='off';field.spellcheck=false;
        field.setAttribute('aria-label',tag+' '+name);
        return ()=>field.value;
      });
      const first=box.querySelector('textarea,input');
      if(first.tagName==='TEXTAREA')label.htmlFor=first.id='pp-first-field';
      else label.removeAttribute('for');
      box.oninput=()=>{
        const next=readers.map(read=>read());
        area.value=encode(parts,next);
        area.dispatchEvent(new Event('input',{bubbles:true}));
        const restored=decode(parts,area.value);
        if(!restored||next.some((value,i)=>value.trim()&&value!==restored[i])){
          plain();
          area.focus();
        }
      };
    }
    build();
  }
  return Object.freeze({mount,layout,encode,decode,missing});
})();
;
'use strict';

// One view per question. The adapter checks permissions again on each read.
// Never send a student's answer, mark or comment to the scheme endpoint.
window.PaperScheme=(()=>{
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  const marks=n=>n+(n===1?' mark':' marks');
  function feedback(host,comment,teacher){
    host.replaceChildren();
    if(!comment.trim())return;
    // Only format explicit submarks. Older free-text feedback stays verbatim.
    const lines=comment.split(/\r\n?|\n/).map(text=>{
      const match=/^\s*((?:Q\d{1,2})?(?:\s*\([a-z0-9]{1,4}\)){1,3})\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*[-–—:]\s*(.+)$/i.exec(text);
      if(!match||!Number(match[3])||Number(match[2])>Number(match[3]))return {text};
      return {part:match[1],score:Number(match[2]),max:Number(match[3]),text:match[4]};
    });
    if(!lines.some(row=>row.part)){
      if(teacher)return; // The editable field already shows this text.
      add(host,'strong','','Teacher comment');
      add(host,'p','',comment);
      return;
    }
    add(host,'strong','',teacher?'Teacher feedback · Student view':'Teacher feedback');
    for(const {part,score,max,text} of lines){
      if(!part){if(text.trim())add(host,'p','',text);continue;}
      const line=add(host,'div','ps-point'+(score<max?' ps-lost':''));
      add(line,'strong','',part+' · '+score+'/'+max);
      add(line,'span','',score<max?marks(max-score)+' lost':'Full marks');
      add(line,'p','',text);
    }
  }

  function validImage(url){
    // Keep binary, dimension and static-image checks identical to the adapter.
    return typeof url==='string'&&url.length<=800000&&
      (url.startsWith('data:image/png;base64,')||url.startsWith('data:image/webp;base64,'))&&
      window.ClassCloud.schemeImage(url)===true;
  }
  function validPart(p){
    return p&&typeof p.part==='string'&&p.part.trim()&&p.part.length<=64&&
      Number.isInteger(p.max)&&p.max>0&&p.max<=100&&
      [p.answer,p.criteria].every(t=>typeof t==='string'&&t.length<=16000)&&
      (p.answer.trim()||p.criteria.trim());
  }
  function pages(parent,images,onError){
    if(!Array.isArray(images)||images.length>6||!images.every(validImage))throw Error();
    if(!images.length)return;
    const original=add(parent,'details','ps-original');
    add(original,'summary','','Original mark scheme'+(images.length>1?' · '+images.length+' pages':''));
    original.ontoggle=()=>{
      if(!original.open)return;
      original.ontoggle=null;
      const zoom=add(original,'button','ps-button','Enlarge pages');
      zoom.type='button';
      const frame=add(original,'div','ps-pages');
      frame.tabIndex=0;
      zoom.onclick=()=>{
        const wide=frame.classList.toggle('ps-wide');
        zoom.textContent=wide?'Fit pages':'Enlarge pages';
      };
      for(const [i,url] of images.entries()){
        const img=add(frame,'img');
        img.alt='Original mark scheme · Page '+(i+1);
        img.onerror=onError;
        img.src=url;
      }
    };
  }
  function guide(host,{id,version,max,active}){
    const panel=add(host,'details','ps-guide');
    add(panel,'summary','','Mark scheme · '+id.split('_').at(-1).toUpperCase());
    const body=add(panel,'div','ps-content');
    let busy=false,loaded=false;
    const live=()=>panel.isConnected&&active();
    function fail(target,message){
      target.replaceChildren();
      add(target,'p','',message).setAttribute('role','status');
      const retry=add(target,'button','ps-button','Retry');
      retry.type='button';
      retry.onclick=()=>{if(retry.isConnected){loaded=false;return load();}};
    }
    async function load(){
      if(!panel.open||busy||loaded||!live())return;
      busy=true;
      body.replaceChildren();
      add(body,'p','','Loading mark scheme…').setAttribute('role','status');
      try{
        const {parts,images=[]}=await window.ClassCloud.paperScheme(id,version);
        if(!live())return;
        if(!Array.isArray(parts)||!parts.length||parts.length>64||!parts.every(validPart)||
            parts.reduce((n,p)=>n+p.max,0)!==max)throw Error();
        body.replaceChildren();
        for(const part of parts){
          const box=add(body,'div','ps-part');
          add(box,'strong','',part.part+' · '+marks(part.max));
          if(part.answer.trim()){
            add(box,'small','','Answer guide');
            add(box,'p','',part.answer);
          }
          if(part.criteria.trim()){
            add(box,'small','','Marking criteria');
            add(box,'p','',part.criteria);
          }
        }
        const scans=add(body,'div');
        const unavailable=()=>{
          if(live()&&scans.isConnected)fail(scans,'The original mark scheme could not be displayed.');
        };
        try{pages(scans,images,unavailable);}catch{unavailable();}
        loaded=true;
      }catch{
        if(live())fail(body,'The mark scheme could not be loaded.');
      }finally{busy=false;}
    }
    panel.ontoggle=load;
  }
  function mount(parent,options){
    const {id,version,max,teacher=false,returned,active}=options;
    if(!Number.isInteger(version)||version<1||version>10||!/^9618_[msw]\d\d_1[123]_q[1-9]\d?$/.test(id)||
        !Number.isInteger(max)||max<1||!active())return;
    if(!teacher&&(returned?.version!==version||typeof returned.items?.[id]?.comment!=='string'))return;
    const host=add(parent,'div','paper-scheme');
    const notes=add(host,'div','ps-notes'+(teacher?'':' pp-teacher-note'));
    let previous;
    function update(comment){
      if(previous===comment)return;
      feedback(notes,comment,teacher);
      previous=comment;
    }
    if(!teacher)update(returned.items[id].comment);
    if(typeof window.ClassCloud?.paperScheme==='function')guide(host,options);
    return {update};
  }
  return Object.freeze({mount});
})();
;
'use strict';

// The catalogue contains metadata only. Original pages and mark schemes
// are fetched for the current question. Answers stay in this view's memory.
window.PastPapers=(()=>{
  const size=10;
  const natural=(a,b)=>a.localeCompare(b,'en',{numeric:true});
  const words=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\bch(?:apter)? +(\d+)/g,'ch$1').trim();
  const points=n=>n+(n===1?' mark':' marks');
  const add=(host,tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    host.append(n);
    return n;
  };
  function button(host,cls,label,fn){
    const b=add(host,'button',cls,label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function item(row,teacher,course){
    const {id,marks,topic,chapters,tags}=row;
    if(!/^9618_[sw]\d\d_[1-4][1-3]_q[1-9]\d?$/.test(id)||!Number.isInteger(marks)||marks<1||marks>100||
        typeof topic!=='string'||!Array.isArray(chapters)||!Array.isArray(tags))throw Error();
    const [,series,paper,q]=id.split('_'),year='20'+series.slice(1),summer=series[0]==='s';
    const season=(summer?'May/June ':'Oct/Nov ')+year;
    const source='9618/'+paper+' · '+season+' · '+q.toUpperCase();
    const locked=!teacher&&(row.locked===true||Object.hasOwn(window.ClassCloud.paperMaxima||{},id));
    const local=(Number(paper)<30)===(course!=='g12');
    const index=words([source,id,topic,...tags,...chapters.map(c=>'Chapter '+c),'P'+paper[0],
      'Paper '+paper[0],summer?'Jun':'October November'].join(' '));
    return {id,topic,marks,series,paper,source,season,index,chapters,locked,
      order:(local?'0':'1')+(9999-Number(year))+(summer?'1':'0')+paper+q.slice(1).padStart(2,'0')};
  }
  function download(host,files){
    if(!Array.isArray(files)||files.length>7)throw Error();
    if(!files.length)return;
    const row=add(host,'div','past-files');
    add(row,'strong','','Source files');
    for(const {name,base64} of files){
      if(typeof name!=='string'||name.length>80||!/^[-A-Za-z0-9_ ]+\.txt$/i.test(name)||
          typeof base64!=='string'||base64.length>12000)throw Error();
      const raw=atob(base64);
      if(btoa(raw)!==base64||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(raw))throw Error();
      button(row,'past-link',name,()=>{
        const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'text/plain'}));
        const a=document.createElement('a');
        a.href=url;a.download=name;
        try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      });
    }
  }
  function pages(host,images,title,failed){
    if(!Array.isArray(images)||!images.length)throw Error();
    const sizes=images.map(url=>{
      if(typeof url!=='string'||url.length>760000||!url.startsWith('data:image/webp;base64,'))throw Error();
      const {width,height,blob}=window.ClassCloud.losslessImage(url,760000);
      if(blob.type!=='image/webp')throw Error();
      return {width,height};
    });
    const frame=add(host,'div','past-pages');
    frame.tabIndex=0;
    frame.setAttribute('role','region');
    frame.setAttribute('aria-label',title);
    for(const [i,url] of images.entries()){
      const image=add(frame,'img');
      image.alt=title+' · Page '+(i+1)+' of '+images.length;
      image.width=sizes[i].width;image.height=sizes[i].height;
      if(i)image.loading='lazy';
      image.decoding='async';
      image.onerror=()=>{if(frame.isConnected)failed();};
      image.src=url;
    }
    return frame;
  }

  let current;
  function stop(){
    current?.drafts.clear();
    current?.root.remove();
    current=null;
  }
  window.addEventListener('pagehide',stop);
  window.addEventListener('cs-session-ended',e=>{
    if(current&&e.detail?.role===(current.teacher?'teacher':'student'))stop();
  });
  function mount(host,{teacher=false,back,homework,course='g11',history={},save,retryOnly=false,focusId,onQuestion}={}){
    if(current?.host===host&&current.teacher===teacher&&current.course===course&&current.root.isConnected)return;
    stop();
    const root=add(host,'section','past-bank');
    const drafts=new Map(),scores=new Map();
    const view=current={host,root,teacher,course,drafts};
    let api,all=[],filtered=[],page=0,generation=0;
    const live=ticket=>current===view&&root.isConnected&&ticket===generation;
    const filters={search:'',paper:'',chapter:'',series:'',status:!teacher&&retryOnly?'retry':''};
    function fail(host,text,retry){
      host.replaceChildren();
      add(host,'p','past-error',text).setAttribute('role','alert');
      button(host,'past-link','Retry',retry);
    }
    function browse(focus){
      const ticket=++generation;
      if(focus)onQuestion?.(null);
      root.replaceChildren();
      if(back)button(root,'past-link','‹ Back',()=>{stop();back();});
      const title=add(root,teacher?'h2':'h1','past-title','Past papers');
      title.tabIndex=-1;
      const form=add(root,'div','past-filters');
      const search=add(form,'input','past-search');
      search.type='search';search.autocomplete='off';search.maxLength=100;
      search.placeholder='Search topics or 9618/12';
      search.setAttribute('aria-label','Search by topic, paper or question number');
      search.value=filters.search;
      search.oninput=()=>{filters.search=search.value;page=0;draw();};
      function select(key,label,values){
        const field=add(form,'select','past-'+key);
        field.setAttribute('aria-label',label);
        add(field,'option','',label).value='';
        for(const [value,text] of values)add(field,'option','',text).value=value;
        field.value=filters[key];
        field.onchange=()=>{filters[key]=field.value;page=0;draw();};
      }
      const papers=[...new Set(all.map(q=>q.paper))].sort();
      const choices=[];
      for(const p of new Set(papers.map(x=>x[0]))){
        choices.push([p,'Paper '+p]);
        for(const code of papers.filter(x=>x.startsWith(p)))choices.push([code,'9618/'+code]);
      }
      select('paper','All papers',choices);
      const series=new Map(all.map(q=>[q.series,q.season]));
      select('series','All series',[...series].sort(([a],[b])=>natural(b.slice(1)+b[0],a.slice(1)+a[0])));
      const chapters=[...new Set(all.flatMap(q=>q.chapters))].sort((a,b)=>a-b);
      select('chapter','All chapters',chapters.map(c=>[String(c),'Chapter '+c]));
      if(!teacher)select('status','All progress',[['retry','To review'],['new','Unmarked'],['full','Full marks']]);
      const line=add(root,'div','past-toolbar');
      const count=add(line,'span','past-count');
      count.setAttribute('role','status');
      const clear=button(line,'past-link','Clear filters',()=>{
        for(const key in filters)filters[key]='';
        page=0;browse();root.querySelector('.past-search').focus({preventScroll:true});
      });
      const rows=add(root,'div','past-list'),nav=add(root,'div','past-pager');
      function draw(){
        if(!live(ticket))return;
        const tokens=words(filters.search).split(' ');
        filtered=all.filter(q=>{
          if(!q.paper.startsWith(filters.paper)||filters.series&&q.series!==filters.series||
              filters.chapter&&!q.chapters.includes(Number(filters.chapter)))return false;
          const score=scores.get(q.id);
          if(filters.status&&(q.locked||(filters.status==='new'?score!=null:
              filters.status==='retry'?!(score<q.marks):score!==q.marks)))return false;
          return tokens.every(t=>/^(?:p|q|ch)?\d+$/.test(t)?(' '+q.index+' ').includes(' '+t+' '):q.index.includes(t));
        });
        const total=Math.ceil(filtered.length/size);
        page=Math.min(page,Math.max(0,total-1));
        clear.hidden=!Object.values(filters).some(Boolean);
        count.textContent=filtered.length+' question'+(filtered.length===1?'':'s');
        rows.replaceChildren();nav.replaceChildren();
        if(!filtered.length)add(rows,'p','past-empty',filters.status==='retry'&&!filters.search&&!filters.paper&&!filters.chapter&&!filters.series?
          'No questions to review.':'No questions match. Try another filter.');
        for(const q of filtered.slice(page*size,(page+1)*size)){
          const b=button(rows,'past-row','',()=>open(q));
          const desc=add(b,'span','past-info');
          add(desc,'strong','',q.source);
          add(desc,'small','',q.topic);
          const score=scores.get(q.id);
          add(b,'span','past-score'+(score<q.marks?' past-review':''),q.locked?'Homework':
            score!=null?score+' / '+q.marks:points(q.marks));
          if(q.id===focus)b.focus({preventScroll:true});
        }
        if(total>1){
          const move=delta=>{page+=delta;draw();rows.firstElementChild?.focus();};
          button(nav,'past-link','‹ Previous',()=>move(-1)).disabled=!page;
          add(nav,'span','',page+1+' / '+total);
          button(nav,'past-link','Next ›',()=>move(1)).disabled=page>=total-1;
        }
      }
      draw();
      if(focus){
        const target=rows.querySelector(':focus')||title;
        target.scrollIntoView({block:'nearest'});
      }
    }
    async function open(q){
      if(current!==view||!root.isConnected)return;
      const ticket=++generation;
      const active=()=>live(ticket);
      const index=filtered.indexOf(q);
      if(index>=0)page=Math.floor(index/size);
      onQuestion?.(q.id);
      root.replaceChildren();
      button(root,'past-link','‹ All questions',()=>browse(q.id));
      const title=add(root,'h2','past-title',q.source);
      title.tabIndex=-1;
      add(root,'p','past-sub',q.topic+' · '+points(q.marks).replace(' ','\u00a0'));
      title.focus({preventScroll:true});
      if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});
      const content=add(root,'div','past-work');
      add(content,'p','past-sub','Loading question…').setAttribute('role','status');
      const unavailable=()=>{if(active())fail(content,'Could not display this question.',()=>open(q));};
      try{
        const {images,files=[]}=await api.question(q.id);
        if(!active())return;
        content.replaceChildren();
        const reader=add(content,'div','past-reader');
        const tools=add(reader,'div','past-toolbar');
        const tabs=add(tools,'div','past-tabs');
        const original=button(tabs,'past-link','Question',()=>show(false));
        let reference,scheme;
        const zoom=button(tools,'past-link','Enlarge',()=>{
          const frame=question.hidden?reference:question;
          zoom.textContent=frame.classList.toggle('past-wide')?'Fit width':'Enlarge';
        });
        const question=pages(reader,images,'Original question',unavailable);
        function show(marking){
          original.setAttribute('aria-pressed',String(!marking));
          scheme?.setAttribute('aria-pressed',String(marking));
          question.hidden=marking;
          if(reference)reference.hidden=!marking;
          zoom.textContent=(marking?reference:question).classList.contains('past-wide')?'Fit width':'Enlarge';
        }
        show(false);
        download(reader,files);
        const response=add(content,'div','past-response');
        if(q.locked){
          add(response,'strong','','G11 homework');
          add(response,'p','past-sub',homework?'Open Homework to submit this question and review returned marks.':
            'This mark scheme is reserved for returned G11 homework.');
          if(homework)button(response,'past-action','Open homework',()=>homework(q.id));
          return;
        }
        const draft=drafts.get(q.id)||{answer:'',checked:false};
        drafts.set(q.id,draft);
        let answer;
        if(!teacher){
          const label=add(response,'label','past-answer','Your answer');
          answer=add(label,'textarea');
          answer.rows=8;answer.autocomplete='off';answer.spellcheck=false;
          answer.maxLength=12000;answer.value=draft.answer;
          answer.placeholder='Include part labels and working.';
          answer.oninput=()=>{draft.answer=answer.value;check.disabled=!draft.answer.trim();};
          add(response,'p','past-sub','Your answer stays on this page. Only your practice check and self-mark are saved.');
        }
        const check=button(response,'past-action',teacher?'View mark scheme':'Check against mark scheme',reveal);
        check.disabled=!teacher&&!draft.answer.trim();
        const status=add(response,'p','past-sub');
        status.setAttribute('role','status');
        const grading=add(response,'div','past-grading');
        function schemeError(){
          if(!active())return;
          show(false);scheme?.remove();scheme=null;
          reference?.remove();reference=null;
          grading.replaceChildren();
          if(answer)answer.readOnly=false;
          check.hidden=false;check.disabled=false;
          check.textContent='Retry';
          status.textContent='Could not open the mark scheme. Please try again.';
        }
        async function reveal(){
          if(!active()||check.disabled||check.hidden||!teacher&&!draft.answer.trim())return;
          check.disabled=true;
          if(answer)answer.readOnly=true;
          status.textContent='Opening mark scheme…';
          try{
            if(!teacher&&!draft.checked){
              await api.attempt(q.id);
              if(!active())return;
              draft.checked=true;
            }
            const data=await api.scheme(q.id);
            if(!active())return;
            reference=pages(reader,data.images,'Mark scheme',schemeError);
            scheme=button(tabs,'past-link','Mark scheme',()=>show(true));
            check.hidden=true;
            status.textContent='';
            show(true);
            if(!teacher)grade(grading,q,active);
            const next=index>=0&&filtered[index+1];
            if(next)button(grading,'past-link','Next question ›',()=>open(next));
            scheme.focus({preventScroll:true});
            tools.scrollIntoView({block:'nearest'});
          }catch{schemeError();}
        }
      }catch{unavailable();}
    }
    function grade(host,q,active){
      const label=add(host,'label','past-self','Self-mark out of '+q.marks);
      const field=add(label,'select');
      add(field,'option','','Choose a mark').value='';
      for(let i=0;i<=q.marks;i++)add(field,'option','',String(i)).value=String(i);
      field.value=String(scores.get(q.id)??'');
      const message=add(host,'p','past-sub');
      message.setAttribute('role','status');
      const commit=button(host,'past-action','Save mark',()=>{
        const score=Number(field.value);
        if(!active()||!commit.isConnected||commit.disabled||!field.value||!Number.isInteger(score)||score<0||score>q.marks)return;
        try{
          if(!save(q.id,score,q.marks))throw Error();
          scores.set(q.id,score);commit.disabled=true;
          message.textContent=score<q.marks?'Saved for review.':'Full marks saved.';
        }catch{message.textContent='Mark not saved. Try again.';}
      });
      commit.disabled=true;
      field.onchange=()=>{
        commit.disabled=field.value===''||Number(field.value)===scores.get(q.id);
        message.textContent='';
      };
    }
    async function load(){
      if(current!==view||!root.isConnected)return;
      const ticket=++generation;
      root.replaceChildren();
      if(back)button(root,'past-link','‹ Back',()=>{stop();back();});
      const area=add(root,'div','past-empty');
      add(area,'p','','Loading past papers…').setAttribute('role','status');
      try{
        api=window.ClassCloud.pastPapers();
        const data=await api.list();
        if(!live(ticket))return;
        all=data.map(r=>item(r,teacher,course)).sort((a,b)=>a.order.localeCompare(b.order));
        for(const q of all){
          const entry=history?.[q.id];
          if(!teacher&&!q.locked&&entry?.[1]===q.marks&&Number.isInteger(entry[0])&&entry[0]>=0&&entry[0]<=q.marks)
            scores.set(q.id,entry[0]);
        }
        browse();
        const target=all.find(q=>q.id===focusId);
        if(target)open(target);
      }catch{
        if(live(ticket))fail(area,'Could not load the past papers. Check your connection.',load);
      }
    }
    return load();
  }
  return Object.freeze({mount,stop});
})();
;
'use strict';

window.HomeworkWorkspace=(()=>{
  const parts=window.HomeworkParts;
  const marks=n=>n+(Number(n)===1?' mark':' marks');

  // Reuse the assignment's own navigation and save guards. No draft state
  // lives on the question buttons.
  function header({panel,items,index,progress,go,add,button}){
    const title=panel.querySelector('h1'),overline=title.previousElementSibling;
    const head=add(panel,'div','hw-question-head');
    panel.insertBefore(head,overline);
    const text=add(head,'div');
    text.append(overline,title);
    if(!go)return;
    const steps=add(head,'div','hw-steps');
    steps.setAttribute('role','group');
    steps.setAttribute('aria-label','Go to question');
    const buttons=items.map((q,i)=>{
      const b=button(steps,'',i+1,()=>{if(i!==index)go(i);});
      if(i===index)b.setAttribute('aria-current','step');
      return b;
    });
    function refresh(){
      buttons.forEach((b,i)=>{
        const q=items[i],state=progress(q);
        const text='Question '+(i+1)+(q.title?' · '+q.title:'')+' · '+marks(q.marks)+' · '+state;
        b.setAttribute('aria-label',text);
        b.title=text;
        b.dataset.state=state;
      });
    }
    refresh();
    return refresh;
  }

  function shortcuts({left,right,add,button}){
    const nav=add(left.parentNode,'div','hw-shortcuts');
    left.before(nav);
    for(const [target,text] of [[left,'Question'],[right,'Answer']]){
      target.tabIndex=-1;
      button(nav,'',text,()=>{
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
      });
    }
  }

  function paper({panel,area,add,button,expandImage,item}){
    const grid=add(panel,'div','hw-paper-grid');
    const left=add(grid,'div','hw-paper-source'),right=panel.querySelector('.pp-response');
    const tools=panel.querySelector('.pp-tools'),frame=panel.querySelector('.pp-view');
    left.append(tools,frame);
    grid.append(right);
    const expand=button(tools.querySelector('.pp-zoom'),'hw-expand','Enlarge',()=>{
      const wide=grid.classList.toggle('hw-wide');
      expand.textContent=wide?'Back to answer':'Enlarge';
      expand.setAttribute('aria-expanded',String(wide));
      expandImage(wide);
      (wide?left:right).scrollIntoView({block:'start'});
    });
    expand.setAttribute('aria-expanded','false');
    // Insert only the requested label. Never replace a selection or add a
    // question-specific outline to an existing draft.
    const toolsRow=add(right,'div','hw-labels');
    area.before(toolsRow);
    add(toolsRow,'span','','Insert part');
    const tags=window.PaperParts?.layout(item)?.map(part=>part[0]);
    for(const label of tags||['(a)','(b)','(c)','(d)','(i)','(ii)','(iii)']){
      const insert=button(toolsRow,'',label,()=>{
        if(area.readOnly||area.disabled)return;
        const pos=area.selectionStart;
        const nested=label.startsWith('(i')&&/\([a-d]\) *$/.test(area.value.slice(0,pos));
        const prefix=!nested&&pos&&area.value[pos-1]!=='\n'?'\n':'';
        area.focus({preventScroll:true});
        area.setRangeText(prefix+label+' ',pos,pos,'end');
        area.dispatchEvent(new Event('input',{bubbles:true}));
      });
      insert.setAttribute('aria-label','Insert '+label);
    }
    area.placeholder='Use the part labels on the paper. Show your working where asked.';
    window.PaperParts?.mount({item,area,add,button,toolsRow,frame});
    shortcuts({left,right,add,button});
  }

  function instruction(add,host,text){
    const match=text.match(/^\(([abc])\) (.*) \[(\d+)\]$/);
    if(!match)return add(host,'p','hw-text',text);
    const row=add(host,'div','hw-instruction');
    add(row,'strong','','('+match[1]+')');
    add(row,'span','',match[2]);
    add(row,'small','',marks(match[3]));
    return row;
  }
  function reading({q,left,right,add,button}){
    shortcuts({left,right,add,button});
    const [brief,...prompts]=q.prompt.split('\n\n');
    const multi=!!parts.decode(q.id,'');
    add(left,'h2','hw-caption',q.task?'Your task':q.id==='program'?'Loan terminal':'Reference');
    add(left,'p','hw-text',brief);
    const sample=(caption,text)=>{
      const block=add(left,'div','hw-sample');
      add(block,'div','hw-caption',caption);
      add(block,'pre','',text);
    };
    function bullets(text){
      const [intro,...lines]=text.replace(/ \[\d+\]$/,'').split(/• /);
      if(intro.trim())add(left,'p','hw-text',intro.trim());
      const list=add(left,'ol','hw-requirements');
      for(const line of lines)add(list,'li','',line.trim());
    }
    function reference(text,open=false){
      const details=add(left,'details','hw-reference');
      details.open=open;
      add(details,'summary','','Instruction set');
      const list=add(details,'dl');
      for(const line of text.split('\n')){
        const [op,meaning]=line.split(/\s{2,}/);
        add(list,'dt','',op);
        add(list,'dd','',meaning);
      }
    }
    if(q.task){
      bullets(prompts[0]);
      add(left,'p','hw-text',prompts[1]);
      sample('Example calls',q.code);
    }else if(q.id==='program'){
      bullets(prompts[0]);
      add(left,'p','hw-text',prompts[1]);
      reference(q.code,true);
    }else if(q.id==='trace'){
      const [data,program,ops]=q.code.split('\n\n');
      const table=add(left,'table','hw-memory');
      table.setAttribute('aria-label','Initial memory');
      for(const line of data.split('\n')){
        const row=add(table,'tr');
        const [name,...cells]=line.split(/\s{2,}/);
        add(row,'th','',name).scope='row';
        for(const cell of cells)add(row,'td','',cell);
      }
      sample('Program',program);
      reference(ops);
    }else sample(q.id==='clauses'?'Catalogue':'Facts',q.code);
    if(multi){
      const questions=add(left,'div','hw-text-questions');
      for(const text of prompts)instruction(add,questions,text);
    }
  }

  // The original textarea remains the single source for checks, backups and
  // submissions. Prefer text mode to guessing at an older answer's layout.
  function editor({q,input,label,right,add,button,onSwitch}){
    if(!parts.decode(q.id,''))return;
    const head=add(right,'div','hw-field-head');
    input.before(head);
    head.append(label);
    const box=add(right,'div','hw-parts');
    const note=add(right,'small','hw-parts-note');
    note.setAttribute('role','status');
    input.before(box,note);
    const prompts=q.prompt.split('\n\n').slice(1);
    const trace=q.id==='trace';
    let groups=[],rows=[],total,reason,raw=true;
    const values=()=>trace?[rows.map(row=>row.map(field=>field.value)),total.value,reason.value]:
      groups.map(field=>field.value);
    function mode(text){
      raw=text;
      input.hidden=!text;
      box.hidden=text;
      right.parentNode.classList.toggle('hw-split',!text);
      label.htmlFor=text?input.id:box.querySelector('input,textarea').id;
      toggle.textContent=text?(trace?'Use table':'By part'):'Plain text';
      toggle.hidden=text&&!parts.decode(q.id,input.value);
      note.textContent=toggle.hidden?'Keeping your original text layout.':'';
    }
    const toggle=button(head,'hw-toggle','',()=>{
      // A diagnostic can point at a field that is about to be removed.
      onSwitch();
      if(raw)build();
      else mode(true);
      (raw?input:box.querySelector('input,textarea')).focus({preventScroll:true});
    });
    input.addEventListener('input',()=>{if(raw)mode(true);});
    function write(event){
      const model=values(),next=parts.encode(q.id,model);
      if(next.length>input.maxLength||next.includes('\0')){
        const field=event.target;
        field.value=field.defaultValue;
        note.textContent='Edit was not saved. Use up to '+input.maxLength+' characters of plain text across all parts.';
        return;
      }
      if(event)event.target.defaultValue=event.target.value;
      note.textContent='';
      input.value=next;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if(!parts.decode(q.id,next)){
        mode(true);
        input.focus();
      }
    }
    box.oninput=write;
    box.onkeydown=e=>input.onkeydown?.(e);
    function field(host,tag,value,id,caption,hint=''){
      const node=add(host,tag);
      node.id=id;
      node.setAttribute('aria-label',caption);
      node.setAttribute('autocomplete','off');
      node.autocapitalize='off';node.spellcheck=false;
      node.defaultValue=node.value=value;
      node.placeholder=hint;
      if(tag==='textarea')node.rows=2;
      else node.inputMode='numeric';
      return node;
    }
    function traceFields([data,b,why]){
      instruction(add,box,prompts[0]);
      const table=add(box,'table','hw-loads');
      table.setAttribute('aria-label','Values after each LDX');
      const header=add(add(table,'thead'),'tr');
      const columns=['IX','Address','ACC'];
      for(const name of ['Load',...columns])add(header,'th','',name).scope='col';
      const body=add(table,'tbody');
      rows=[];
      const actions=add(box,'div','hw-row-actions');
      const plus=button(actions,'','+ Add row',()=>{append(['','','']);rows.at(-1)[0].focus();});
      const minus=button(actions,'','Remove last row',()=>{
        if(rows.at(-1).some(c=>c.value.trim())&&!window.confirm('Remove the last load and its values?'))return;
        rows.pop();body.lastElementChild.remove();
        size();write();
        plus.focus();
      });
      function size(){
        minus.disabled=rows.length===1;
        plus.disabled=rows.length>=100;
      }
      function append(row){
        const tr=add(body,'tr'),n=rows.length+1;
        add(tr,'th','',n).scope='row';
        rows.push(row.map((value,i)=>field(add(tr,'td'),'input',value,'load-'+n+'-'+i,'Load '+n+' '+columns[i])));
        size();
      }
      for(const row of data)append(row);
      instruction(add,box,prompts[1]);
      const value=add(box,'label','hw-total','Final M[210]');
      total=field(value,'input',b,'final-total','Final value of M[210]');
      reason=field(box,'textarea',why,'trace-reason','Reason for skipping address 203','Explain why address 203 is skipped.');
    }
    function build(){
      const model=parts.decode(q.id,input.value);
      if(!model)return mode(true);
      box.replaceChildren();
      if(trace)traceFields(model);
      else groups=prompts.map((text,i)=>{
        const prompt=instruction(add,box,text);
        prompt.id='part-label-'+i;
        const letter='abc'[i];
        const node=field(box,'textarea',model[i],'part-'+letter,'Part '+letter);
        node.setAttribute('aria-labelledby',prompt.id);
        return node;
      });
      mode(false);
    }
    build();
    // Link a checker diagnostic back to the corresponding visible control.
    return (host,n)=>{
      if(raw||!Number.isInteger(n)||n<1)return false;
      const lines=input.value.split('\n');
      let start=n-1;
      while(start>=0&&!/^\([abc]\) /.test(lines[start]))start--;
      if(start<0)return false;
      const part=lines[start][1],offset=n-1-start;
      let target=groups['abc'.indexOf(part)],line=offset;
      if(trace){
        target=part==='a'?rows.filter(row=>row.some(c=>c.value.trim()))[offset]?.[0]:offset?reason:total;
        line=Math.max(0,offset-1);
      }
      if(!target)return false;
      button(host,'coach-line','Go to ('+part+')',()=>{
        target.focus();
        const text=target.value.split('\n');
        const pos=text.slice(0,line).reduce((s,value)=>s+value.length+1,0);
        target.setSelectionRange(pos,pos+(text[line]?.length||0));
        target.scrollIntoView({block:'nearest'});
      });
      return true;
    };
  }
  function preview({panel,entries,add}){
    const details=add(panel,'details','hw-preview');
    add(details,'summary','','Preview my answers');
    for(const {title,text} of entries){
      add(details,'strong','',title);
      add(details,'pre','',text.trim()?text:'No answer');
    }
    return details;
  }

  return Object.freeze({header,paper,reading,editor,preview});
})();
;
'use strict';

// Optional help for the editable copy only. Nothing in this view sets a
// submission flag, awards a mark or becomes part of a synced draft.
window.G12Checks=(()=>{
  const scope={
    clauses:'Part (c) · Two facts',
    rules:'Parts (a) and (b) · Rule and goal',
    trace:'Load rows and total',
    program:'Stock and result'
  };
  function check(q,raw){
    if(!raw.trim())return {status:'limited',title:'Try the question first',hint:'Write an answer above to get feedback.'};
    switch(q.id){
      case 'clauses':case 'rules':return window.G12Logic.check(q.id,raw);
      case 'trace':return window.G12Trace.check(raw,q.code);
      case 'program':return window.G12Assembly.check(raw);
    }
  }
  function table(host,add,labels,cls){
    const view=add(host,'table',cls);
    const header=add(add(view,'thead'),'tr');
    for(const label of labels)add(header,'th','',label).scope='col';
    return add(view,'tbody');
  }
  function compare(host,add,ex){
    add(host,'p','sim-start','Starting stock '+ex.stock+' · Previous result '+ex.previous);
    const body=table(host,add,['At END','Expected','Yours'],'sim-compare');
    for(const [label,value,expected] of [['Stock',ex.actualStock,ex.expectedStock],['Result',ex.actualResult,ex.expectedResult]]){
      const row=add(body,'tr');
      add(row,'th','',label).scope='row';
      add(row,'td','',expected);
      const cell=add(row,'td',value===expected?'':'sim-diff',value);
      if(value!==expected)cell.setAttribute('aria-label',value+' differs from expected '+expected);
    }
  }
  function trace(host,add,report,raw){
    const box=add(host,'details','sim-trace');
    add(box,'summary','','Instruction trace');
    const draw=({steps,example,detail})=>{
      content.replaceChildren();
      add(content,'p','sim-key','After each instruction · 220 is stock, 221 is the result.');
      if(report.status==='pass'&&detail)add(content,'p','sim-key',detail);
      const body=table(content,add,['Line','Code','ACC','220','221'],'sim-steps');
      let last=example?{stock:example.stock,result:example.previous}:null;
      for(const step of steps){
        const row=add(body,'tr');
        add(row,'th','',step.line).scope='row';
        const op=add(row,'td','',step.op);
        if('comparison' in step)add(op,'small','',step.comparison?'Equal':'Not equal');
        if('jump' in step)add(op,'small','',step.jump?'Jump to '+step.jump:'No jump');
        for(const k of ['acc','stock','result']){
          const changed=last&&last[k]!==undefined&&step[k]!==last[k];
          add(row,'td',changed?'sim-changed':'',step[k]??'–');
        }
        last=step;
      }
    };
    if(report.status==='pass'){
      const choice=add(box,'select');
      choice.setAttribute('aria-label','Trace starting stock and previous result');
      const cases=[[1,0],[0,1],[99,1]];
      for(const [n,[stock,prior]] of cases.entries()){
        add(choice,'option','','Stock '+stock+' · Previous result '+prior).value=String(n);
      }
      choice.onchange=()=>draw(window.G12Assembly.run(raw,...cases[Number(choice.value)]));
    }
    const content=add(box,'div');
    draw(report);
  }
  function mount(q,{input,controls,result,add,button,onCheck,lineLink}){
    if(!Object.hasOwn(scope,q.id))return;
    const run=()=>{
      const raw=input.value;
      result.replaceChildren();
      const area=add(result,'div','library-check');
      let report;
      try{report=check(q,raw);}
      catch{
        report={status:'unavailable',title:'Check unavailable',hint:'Keep editing or submit as usual. Your teacher will review the answer.'};
      }
      area.dataset.status=report.status;
      const head=add(area,'div','check-head');
      add(head,'strong','',report.title);
      if(!lineLink?.(head,report.line))window.CodeCoach.lineLink(input,button,head,report.line);
      if(report.detail&&report.status!=='pass')add(area,'p','check-detail',report.detail);
      if(report.example&&report.status!=='pass')compare(area,add,report.example);
      add(area,'p','',report.hint);
      if(report.steps?.length)trace(area,add,report,raw);
      onCheck?.(report.status,report);
      result.scrollIntoView({block:'nearest'});
    };
    const action=button(controls,'small-btn','Check answer',run);
    const label=add(controls,'span','check-scope',scope[q.id]);
    label.id='check-scope';
    action.setAttribute('aria-describedby',label.id);
    input.onkeydown=e=>{
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();run();}
    };
  }
  return Object.freeze({mount});
})();
;
'use strict';

// Each blank has a narrow, stated format. Compare only the expected tokens
// or printed output. No part of a learner's answer is executed.
window.G12RecallOOP=(()=>{
  const result=(ok,message)=>({ok,message});
  function example(item,accept,feedback=[]){
    const check=raw=>{
      if(typeof raw!=='string'||raw.length>160||/[\r\n]/.test(raw)||!raw.trim())
        return result(false,'Enter one short line.');
      const line=raw.trim().replace(/[ \t]+/g,' ');
      if(/[<>] =/.test(line))return result(false,'Keep both characters of each comparison operator together.');
      // Leave spaces inside identifiers and multi-character operators intact.
      const text=line.replace(/ *(<=|>=|==|=|\.|-) */g,'$1');
      if(accept(text))return result(true,item.explain);
      const match=feedback.find(([pattern])=>pattern.test(text));
      return result(false,match?match[1]:item.hint);
    };
    return Object.freeze({...item,check});
  }
  const assignment=[
    [/==/,'A double equals sign compares values. Use one equals sign to store a value.'],
    [/^__/,'A name on its own is local to the method. Attach the field to the current object.'],
    [/^self\._?[^_]/,'Use exactly two leading underscores on the private field.']
  ];
  const returning=[
    [/^print\b/,'Printing displays the value. Use return to send it back to the caller.'],
    [/^self\./,'Start the line with the Python keyword that sends a value back.'],
    [/^return[ (]+__/,'The value belongs to this object. Qualify the field with self.']
  ];
  const statement=line=>line.replace(/ *;$/,'');
  // Strip a pair only if it surrounds the whole expression. In (a)and(b)
  // the first closing parenthesis belongs to the first comparison alone.
  function ungroup(text){
    text=text.trim();
    while(text.startsWith('(')&&text.endsWith(')')){
      let depth=0;
      for(let i=0;i<text.length;i++){
        if(text[i]==='(')depth++;
        else if(text[i]===')'&&--depth===0&&i<text.length-1)return text;
      }
      if(depth!==0)return text;
      text=text.slice(1,-1).trim();
    }
    return text;
  }
  function range(text){
    const halves=ungroup(text).split(/\band\b/).map(part=>
      ungroup(part).split(/(<=|>=)/).map(ungroup).join(''));
    if(halves.length===1)return halves[0]==='0<=level<=self.__limit'||halves[0]==='self.__limit>=level>=0';
    return halves.length===2&&halves.some(s=>s==='0<=level'||s==='level>=0')&&
      halves.some(s=>s==='level<=self.__limit'||s==='self.__limit>=level');
  }
  const book=[
    example({
      title:'Set the starting gear',
      prompt:'Replace ___ with one assignment that stores gear in the private field __gear of this bike.',
      code:'class Bike:\n    def __init__(self, gear):\n        ___',
      placeholder:'One Python assignment',
      answer:'self.__gear = gear',
      hint:'Put the field on the left and the constructor parameter on the right.',
      explain:'Each call to Bike creates a new object. Assigning to self.__gear gives that bike its own gear.'
    },s=>/^self\.__gear=(?:gear|\( *gear *\))$/.test(statement(s)),[
      ...assignment,
      [/^gear=self\./,'The field is the destination. Swap the two sides of the assignment.'],
      [/^Bike\./,'A field on Bike would be shared by every bike. Use the current instance.']
    ]),
    example({
      title:'Read the duration',
      prompt:'The seconds parameter is an integer. Complete duration with one return statement that returns the stored field directly, without conversion.',
      code:'class Clip:\n    def __init__(self, seconds):\n        self.__seconds = seconds\n\n    def duration(self):\n        ___',
      placeholder:'One return statement',
      answer:'return self.__seconds',
      hint:'Read the private field set by the constructor through self.',
      explain:'The parameter seconds exists inside __init__. Another method can retrieve the stored integer through self.'
    },s=>/^return(?: self\.__seconds| ?\( *self\.__seconds *\))$/.test(statement(s)),[
      ...returning,
      [/\bint\b/,'The constructor already stores an integer. Return the field directly.'],
      [/\bstr\b/,'The stored value is already an integer. Converting it to text changes its type.'],
      [/^return seconds$/,'The constructor parameter is out of scope inside duration. Read the field instead.']
    ]),
    example({
      title:'Trace two tickets',
      prompt:'What does the last line print? Enter the two numbers in order, separated by a space.',
      code:'class Ticket:\n    def __init__(self, row):\n        self.__row = row\n\n    def row(self):\n        return self.__row\n\na = Ticket(4)\nb = Ticket(9)\nprint(b.row(), a.row())',
      placeholder:'Two numbers',
      answer:'9 4',
      hint:'Track the row on each ticket separately, then read the print call from left to right.',
      explain:'The call reads b first, then a. The second constructor call leaves the first ticket’s row unchanged.'
    },s=>s==='9 4',[
      [/^4 9$/,'Look at which ticket the print call reads first.'],
      [/^(4 4|9 9)$/,'Each instance has its own __row. One ticket cannot overwrite the other here.']
    ]),
    example({
      title:'Build a race label',
      prompt:'The name is text and the bib number is an integer. Fill ___ with one call to str to complete the label.',
      code:"class Runner:\n    def __init__(self, name, bib):\n        self.__name = name\n        self.__bib = bib\n\n    def label(self):\n        text = self.__name + ' #'\n        return text + ___",
      placeholder:'A Python expression',
      answer:'str(self.__bib)',
      hint:'Pass the stored bib number as the argument to str.',
      explain:'The label joins strings. Convert the number when building the label so the stored bib stays an integer.'
    },s=>/^str ?\( *self\.__bib *\)$/.test(s),[
      [/^self\.__bib$/,'Python cannot join a string and an integer with +. Convert the number to text.'],
      [/^str ?\( *bib *\)$/,'The label method needs the bib stored on the runner. The parameter bib is local to the constructor.']
    ])
  ];
  const log=[
    example({
      title:'Start with an empty cart',
      prompt:'Replace ___ with one assignment. Each new cart starts with zero items in its private field __count, whatever its capacity.',
      code:'class Cart:\n    def __init__(self, capacity):\n        self.__capacity = capacity\n        ___',
      placeholder:'One Python assignment',
      answer:'self.__count = 0',
      hint:'Initialise the item count on this cart with the integer zero.',
      explain:'Capacity is the upper limit. The current count starts at zero and can change as items are added.'
    },s=>/^self\.__count=(?:0|\( *0 *\))$/.test(statement(s)),[
      ...assignment,
      [/capacity$/,'A new cart is empty. Its capacity tells you how much it can hold.'],
      [/[\'"]0[\'"]$/,'Use an integer so later methods can add to the count.']
    ]),
    example({
      title:'Allow both endpoints',
      prompt:'A speaker accepts any integer level from 0 through self.__limit, inclusive. Fill ___ with the condition using <= or >=. Omit if and the colon.',
      code:'def set_level(self, level):\n    if ___:\n        self.__level = level\n        return True\n    return False',
      placeholder:'A Python condition',
      answer:'0 <= level <= self.__limit',
      hint:'Compare level with both 0 and self.__limit. Both comparisons must hold.',
      explain:'Equality at either boundary is valid. Test the proposed level before changing the saved setting.'
    },range,[
      [/^if\b|:$/,'Enter just the condition. The if and colon are already in the code.'],
      [/\bor\b/,'Try a negative level. It passes the upper test, so both checks must be required.'],
      [/[<>](?!=)/,'A strict comparison rejects a boundary. Test zero and the limit itself.'],
      [/self\.__level/,'Check the incoming level. The field still holds the old setting.']
    ]),
    example({
      title:'Reject an invalid score',
      prompt:'What does the last line print? Enter a Python Boolean and a number separated by a space.',
      code:'class Score:\n    def __init__(self):\n        self.value = 0\n\n    def set(self, n):\n        if n < 0 or n > 5:\n            return False\n        self.value = n\n        return True\n\ns = Score()\ns.set(4)\nprint(s.set(7), s.value)',
      placeholder:'Boolean then number',
      answer:'False 4',
      hint:'Follow the call with 7 until it returns. Does it ever reach the assignment?',
      explain:'The first call stores 4. The next call exits with False before it can change that value.'
    },s=>s==='False 4',[
      [/^True\b/,'The second call requests 7. Check the upper limit before deciding what it returns.'],
      [/^False 0$/,'The constructor runs only once. Rejection leaves the most recent valid score in place.'],
      [/^False 7$/,'The return exits the method before the assignment can run.'],
      [/^false 4$/i,'Use the same capitalisation that Python displays for a Boolean.']
    ]),
    example({
      title:'Count free seats',
      prompt:'Complete free with one return statement using subtraction. The number of occupied seats can change between calls.',
      code:'class Coach:\n    def __init__(self, seats):\n        self.__seats = seats\n        self.__taken = 0\n\n    def free(self):\n        ___',
      placeholder:'One return statement',
      answer:'return self.__seats - self.__taken',
      hint:'Read both fields on the current coach. Subtract occupied seats from total seats.',
      explain:'Computing the difference inside free uses the latest count of occupied seats on every call.'
    },s=>/^return(?: self\.__seats-self\.__taken| ?\( *self\.__seats-self\.__taken *\))$/.test(statement(s)),[
      ...returning,
      [/__taken-self\.__seats/,'Try 10 seats with 3 taken. Which value should come first to give 7 free seats?'],
      [/^return self\.__seats$/,'The coach may already have passengers. Include the current occupied count.']
    ])
  ];
  return Object.freeze({book:Object.freeze(book),log:Object.freeze(log)});
})();
;
'use strict';

// One line per response. Keep case significant for constants and variables.
// Read only the small predicate forms shown in these examples.
window.G12RecallLogic=(()=>{
  const yes=message=>({ok:true,message});
  const retry=message=>({ok:false,message});
  const variable=word=>/^[A-Z]/.test(word);
  // A group may enclose the whole conjunction or either individual test.
  // Never strip the two different pairs in "(a(X)) AND (b(X))" as one.
  function ungroup(text){
    text=text.trim();
    while(text.startsWith('(')&&text.endsWith(')')){
      let depth=0;
      for(let i=0;i<text.length;i++){
        if(text[i]==='(')depth++;
        if(text[i]===')'&&--depth===0&&i<text.length-1)return text;
      }
      if(depth!==0)return text;
      text=text.slice(1,-1).trim();
    }
    return text;
  }
  function atom(text){
    const match=/^([a-z]\w*)\s*\(\s*([a-zA-Z]\w*)\s*(?:,\s*([a-zA-Z]\w*)\s*)?\)$/.exec(text.trim());
    return match&&{name:match[1],first:match[2],second:match[3]};
  }
  function pack(items){
    return Object.freeze(items.map(({check,...item})=>Object.freeze({...item,check(raw){
      if(typeof raw!=='string'||raw.length>160||/[\r\n\0\u2028\u2029]/.test(raw)||!raw.trim())
        return retry('Enter one line of up to 160 characters.');
      return check(raw.trim().replace(/\.$/,'').trimEnd());
    }})));
  }

  const clauses=pack([
    {
      title:'Count the clauses',
      prompt:'How many clauses are in this weather program? Give one number.',
      code:'rain(hill).\nrain(lake).\nroof(hill).\nshelter(X) IF rain(X)\n  AND roof(X).',
      placeholder:'Number of clauses',
      answer:'4',
      hint:'Follow each statement to its full stop, even if it wraps onto another line.',
      explain:'Each of the three facts counts once. The entire shelter rule adds one clause, including both conditions.',
      check(text){
        if(/^(?:0*4|four)(?:\s+clauses)?$/i.test(text))return yes('Three facts and one rule make four clauses.');
        if(/^(?:0*3|three)\b/i.test(text))return retry('Count the rule as well as the facts.');
        if(/^(?:0*5|five)\b/i.test(text))return retry('The line starting with AND continues the previous line.');
        return retry('Count each fact and each complete rule once.');
      }
    },
    {
      title:'Spot the rule',
      prompt:'Which numbered line is a rule? Give its line number.',
      code:'1  paid(team7).\n2  enters(T) IF paid(T).\n3  paid(team8).',
      placeholder:'Line number',
      answer:'2',
      hint:'A rule states when its conclusion follows. A fact can stand on its own.',
      explain:'The condition paid(T) must hold for enters(T) to follow. Lines 1 and 3 state facts about particular teams.',
      check(text){
        if(/^(?:line\s*)?(?:0*2|two)$/i.test(text))return yes('Line 2 gives a condition for entry.');
        return retry('Find the line where IF introduces a condition.');
      }
    },
    {
      title:'Name the predicate',
      prompt:'Give the predicate name and arity (number of arguments) in the form name/number.',
      code:'route(tram, park, rink).',
      placeholder:'name/number',
      answer:'route/3',
      hint:'Look before the opening parenthesis for the name. Count the values inside it.',
      explain:'route has three arguments. The two commas separate the vehicle, start and destination.',
      check(text){
        const m=/^([a-zA-Z]\w*)(?:\s*[/,]\s*|\s+)(\d+)(?:\s+arguments?)?$/.exec(text);
        if(!m)return retry('Type the predicate name, a slash and the number of arguments.');
        if(m[1]!=='route')return retry('Copy the lowercase name before the parentheses. The vehicle is an argument.');
        return Number(m[2])===3?yes('The three values give route an arity of 3.'):
          retry('Count all the values between the parentheses, including the vehicle.');
      }
    },
    {
      title:'Add a festival fact',
      prompt:'plays(Band, Stage) records a performance. Write one fact for band echo playing on stage pier. Use lowercase constants.',
      code:'plays(comet, loft).\nplays(nova, lawn).',
      placeholder:'One fact',
      answer:'plays(echo, pier).',
      hint:'Replace both positions in plays(Band, Stage) with the particular names.',
      explain:'The band comes first and the stage second. An uppercase initial would make the name a variable.',
      check(text){
        if(/^\?|\bIF\b/i.test(text))return retry('State the performance directly as a fact. Leave out the query marker and conditions.');
        const fact=atom(text);
        if(fact?.name!=='plays'||!fact.second)return retry('Use plays with two arguments separated by a comma.');
        if(variable(fact.first)||variable(fact.second))return retry('Use a lowercase initial for each constant.');
        if(fact.first==='pier')return retry('The stage goes in the second position. Put the band first.');
        return fact.first==='echo'&&fact.second==='pier'?yes('This fact places echo on stage pier.'):
          retry('Check the band and stage names against the new performance.');
      }
    }
  ]);
  const rules=pack([
    {
      title:'Connect two journeys',
      prompt:'The second train must leave from the arrival station of the first train. Fill the gap with one variable from the rule.',
      code:'trip(A, B) IF train(A, Via)\n  AND train(___, B).',
      placeholder:'Variable name',
      answer:'Via',
      hint:'In train(From, To), the second argument names the arrival station.',
      explain:'Using Via in both places forces the two journeys to meet at the same station. A fresh variable would allow unrelated journeys.',
      check(text){
        if(text==='Via')return yes('Both trains share the transfer station.');
        if(text.toLowerCase()==='via')return retry('Use the exact capitalisation of the variable in the first condition.');
        if(text==='A'||text==='B')return retry('A and B are the endpoints. Find the station between them.');
        return retry('Reuse the variable that receives the first train’s destination.');
      }
    },
    {
      title:'Write a race rule',
      prompt:'A rider can race if entered in heat h2 and wearing a helmet. Write a general race(R) rule using IF and AND. Start the rider variable with a capital letter.',
      code:'entered(jo, h2).\nentered(lee, h1).\nhelmet(jo).\nhelmet(lee).',
      placeholder:'One rule',
      answer:'race(R) IF entered(R, h2) AND helmet(R).',
      hint:'The rider from the rule head must satisfy both conditions. Keep the heat fixed.',
      explain:'Both conditions refer to the same rider. A helmet alone cannot qualify lee because the heat must also match h2.',
      check(text){
        const parts=text.split(/\bIF\b/i);
        if(parts.length!==2)return retry('Use IF to separate the rule head from the conditions.');
        const head=atom(parts[0]);
        if(head?.name!=='race'||head.second||!variable(head.first))
          return retry('Give race one variable beginning with an uppercase letter so the rule applies to any rider.');
        const conditions=ungroup(parts[1]).split(/\bAND\b/i).map(part=>atom(ungroup(part)));
        const entry=conditions.find(c=>c?.name==='entered');
        const helmet=conditions.find(c=>c?.name==='helmet');
        if(conditions.length!==2||!entry?.second||!helmet||helmet.second)
          return retry('Join entered with two arguments and helmet with one argument using AND.');
        if(entry.second!=='h2')return retry('Fix the second argument of entered to the required heat, using a lowercase constant.');
        if(entry.first!==head.first||helmet.first!==head.first)
          return retry('Use the same rider variable in the head and both conditions. Otherwise a different rider could supply the helmet.');
        return yes('A single rider must pass both tests.');
      }
    },
    {
      title:'Ask for a set of results',
      prompt:'grows(Farm, Crop) records what each farm grows. Write one goal to find every farm growing mint. Use a named variable starting with a capital letter.',
      code:'grows(hill, mint).\ngrows(river, peas).\ngrows(coast, mint).',
      placeholder:'One goal',
      answer:'grows(F, mint).',
      hint:'Keep the crop fixed. Leave the farm position free to take different values.',
      explain:'The variable in the first position can match hill and coast. A constant there would test just one farm.',
      check(text){
        const goal=atom(text.replace(/^\?-?\s*/,'').replace(/\?$/,''));
        if(goal?.name!=='grows'||!goal.second)return retry('Query grows with a farm argument and a crop argument.');
        if(goal.first==='mint')return retry('The first position names a farm. Put the crop second.');
        if(goal.second!=='mint')return retry('Keep mint as a lowercase constant in the second position.');
        if(!variable(goal.first))return retry('Use a variable starting with an uppercase letter to find all matching farms.');
        return yes('This goal can return a different farm for each match.');
      }
    },
    {
      title:'Trace every match',
      prompt:'For the goal train(P), try the conditions left to right and facts top to bottom. List the values of P in order, separated by commas.',
      code:'spot(fern, gym).\nspot(ash, yard).\nspot(oak, gym).\nspot(elm, gym).\nready(elm).\nready(ash).\nready(fern).\ntrain(P) IF spot(P, gym)\n  AND ready(P).',
      placeholder:'First match, next match',
      answer:'fern, elm',
      hint:'Start with the spot facts. For each gym candidate, look for ready with that same name.',
      explain:'fern passes both conditions. ash is in the yard, oak lacks a ready fact and elm passes both. The order comes from spot.',
      check(text){
        const names=text.replace(/^\[(.*)\]$/,'$1').trim().split(/\s*,\s*|\s+/);
        if(names.includes('ash'))return retry('Check the location of ash. The first condition requires the gym.');
        if(names.includes('oak'))return retry('Look for a ready fact for oak before including that match.');
        if(names.join(',')==='elm,fern')return retry('Follow the order of the spot facts first. The ready facts filter each candidate.');
        if(names.length===1)return retry('After finding a match, continue through the remaining spot facts.');
        return names.join(',')==='fern,elm'?yes('Both names pass the two tests in the order shown.'):
          retry('List each matching lowercase name once, in the order found.');
      }
    }
  ]);
  return Object.freeze({clauses,rules});
})();
;
'use strict';

// Each check accepts a trace row or one instruction. Nothing is executed.
window.G12RecallAssembly=(()=>{
  const retry=message=>({ok:false,message});
  const line=raw=>typeof raw==='string'&&raw.length<=160&&!/[\r\n\u2028\u2029]/.test(raw)?raw.trim():'';
  function row(item,diagnose){
    const expected=item.answer.split(', ').map(Number);
    return {...item,check(raw){
      const text=line(raw);
      if(!/^\d+(?:(?:\s*[,|]\s*|\s+)\d+)*$/.test(text))
        return retry(expected.length===1?'Enter one denary whole number.':'Enter denary numbers, separated by commas.');
      const values=text.split(/[,|\s]+/).map(Number);
      if(values.length===expected.length&&values.every((n,i)=>n===expected[i]))
        return {ok:true,message:item.explain};
      return retry(diagnose(values));
    }};
  }
  function instruction(item,wrongOp,wrongOperand){
    const [op,arg]=item.answer.split(' ');
    return {...item,check(raw){
      const text=line(raw).toUpperCase();
      if(/^\d+$/.test(text))return retry('Include the instruction name before the address.');
      const parts=text.match(/^([A-Z]+)\s+(\S+)$/);
      if(!parts)return retry('Write one instruction with a space before its operand.');
      if(parts[1]!==op)return retry(wrongOp);
      if(parts[2].startsWith('#'))return retry('The # sign marks a literal. This instruction needs a '+(op==='JPE'?'label.':'memory address.'));
      if(op==='JPE'&&parts[2].endsWith(':'))return retry('Use the colon only where a label is defined.');
      const operand=parts[2].replace(/^0+(?=\d)/,'');
      if(operand!==arg)return retry(wrongOperand);
      return {ok:true,message:item.explain};
    }};
  }

  const trace=[
    row({
      title:'Find the sensor reading',
      prompt:'LDR sets IX and INC adds one to IX. LDX a loads the value at address a + IX into ACC. Give the address read, then ACC.',
      code:'Address  36  37  38  39\nValue     2   8   6   5\n\nLDR #1\nINC IX\nLDX 36',
      placeholder:'Address, ACC',answer:'38, 6',
      hint:'Update IX before adding it to the base. Then look below the address in the table.',
      explain:'IX rises from 1 to 2. The sensor address is 36 + 2 = 38. Its value, 6, goes into ACC.'
    },a=>a.length!==2?'Give two entries in order, first the address and then the value.':
      a[0]===6?'The reading belongs in the second position. Start with its address.':
      a[0]===37?'INC IX runs before LDX. Move one more place along the table.':
      a[0]!==38?'Add the updated IX to the base address 36.':
      'You found the address. Read the value directly below it for ACC.'),
    row({
      title:'Stop at the end marker',
      prompt:'List ACC after each LDX, including the last. LDR sets IX. LDX a reads address a + IX. CMP tests ACC. JPE jumps if equal. INC adds 1 to IX. JMP always jumps.',
      code:'Address  54  55  56  57\nValue     8   3  99   7\n\n      LDR #0\nREAD: LDX 54\n      CMP #99\n      JPE STOP\n      INC IX\n      JMP READ\nSTOP: END',
      placeholder:'ACC values in order',answer:'8, 3, 99',
      hint:'The end marker has to reach ACC before the comparison can detect it.',
      explain:'The loads read 8, 3 and then 99. The last comparison triggers the jump to END, so address 57 is never read.'
    },a=>a[0]===54?'You listed an address. Record the values from the second row.':
      a[0]!==8?'IX starts at zero. Begin with the value at the base address.':
      a[1]!==3?'The first comparison fails. Advance IX by one and follow JMP back to READ.':
      a.length===2?'Include the load that makes the comparison succeed.':
      a[2]===99?'After equality, JPE jumps straight to END. Stop recording loads there.':
      'Check the third load. The comparison happens after ACC receives the value.'),
    row({
      title:'Carry the score forward',
      prompt:'M[a] is the value at address a. LDD loads that value into ACC. ADD adds a memory value to ACC. STO writes ACC to memory. What is the final value of M[90]?',
      code:'Address  88  89  90\nValue     3   1   2\n\nLDD 88\nADD 90\nSTO 90\nLDD 89\nADD 90\nSTO 90',
      placeholder:'Final score',answer:'6',
      hint:'Write the new value under address 90 at the first STO. Use that updated value for the second ADD.',
      explain:'The first store writes 3 + 2 = 5. The next load replaces ACC with 1. Adding the stored 5 gives a final score of 6.'
    },a=>a.length!==1?'Enter just the value after the second store.':
      a[0]===5?'That is the first stored score. Continue through the second load and addition.':
      a[0]===4?'The score already contains 2 at the start. Include it in the first addition.':
      a[0]===3?'The first STO changes address 90. Use the new score in the next ADD.':
      'Keep ACC and address 90 in separate columns. LDD replaces ACC and STO updates the score.'),
    instruction({
      title:'Recover the base address',
      prompt:'Write the missing LDX instruction to read a temperature at address 51. LDR sets IX. LDX a reads address a + IX.',
      code:'LDR #3\n____\nEND',
      placeholder:'LDX followed by a base',answer:'LDX 48',
      hint:'Work backwards from the address read. Which base plus the index gives 51?',
      explain:'LDX 48 adds IX = 3 to the base 48. The processor reads the temperature at address 51.'
    },'Use an indexed load so the instruction takes IX into account.',
    'The operand is the base. Subtract IX from the required address before writing the instruction.')
  ];

  const program=[
    instruction({
      title:'Read a changing value',
      prompt:'Load the current wind speed from address 81 with one instruction. LDD a loads ACC from address a. LDM #n loads the number n. STO a stores ACC at address a.',
      code:'____\nSTO 82\nEND',
      placeholder:'One load instruction',answer:'LDD 81',
      hint:'Choose a load whose result changes when the reading in memory changes.',
      explain:'LDD 81 reads the latest measurement from memory. LDM #81 would put the fixed number 81 in ACC.'
    },'Use the load that reads a memory cell. An immediate load would give the same number every second.',
    'Read from the sensor address. The following STO gives the destination.'),
    instruction({
      title:'Stop the timer at zero',
      prompt:'CMP #0 tests if ACC is zero. Write the jump to FINISH for that case only. Otherwise SUB #1 must run. JPE jumps on equality and JMP always jumps.',
      code:'        CMP #0\n        ____\n        SUB #1\nFINISH: END',
      placeholder:'Jump and label',answer:'JPE FINISH',
      hint:'Try a countdown of 2. The jump must allow execution to reach SUB.',
      explain:'JPE FINISH skips the subtraction only when ACC is zero. A positive countdown falls through to SUB.'
    },'The branch must depend on the comparison. An unconditional jump would always skip SUB.',
    'Use the label attached to END as the jump destination.'),
    instruction({
      title:'Keep the original reading',
      prompt:'LDD reads a value into ACC. SUB #2 reduces it by 2. Write one instruction to save the result at 65 and keep the original at 64. STO a writes ACC to address a.',
      code:'LDD 64\nSUB #2\n____\nEND',
      placeholder:'One store instruction',answer:'STO 65',
      hint:'ACC already holds the corrected reading. Which memory cell should change?',
      explain:'STO 65 saves the result in the second cell. The original measurement at 64 is still available.'
    },'The calculation is complete. Write ACC to memory before the program stops.',
    'Use the destination for the correction. Writing back to the input address would lose the original.'),
    row({
      title:'Spot a missing store',
      prompt:'At END, give ACC, then M[86]. LDD a loads ACC from M[a]. CMP tests ACC. JPE jumps if equal. LDM #n sets ACC to n. Only STO writes memory.',
      code:'M[85] = 2    M[86] = 9\n\n     LDD 85\n     CMP #2\n     JPE LOW\n     LDM #6\n     STO 86\n     END\nLOW: LDM #1\n     END',
      placeholder:'ACC, M[86]',answer:'1, 9',
      hint:'Trace the branch that is actually taken. Check whether it reaches a store instruction.',
      explain:'The value 2 triggers the jump to LOW. LDM #1 changes ACC to 1. This path never executes STO, so the previous value 9 remains in memory.'
    },a=>a.length!==2?'Enter the final register value followed by the value at address 86.':
      a[0]===6?'The comparison succeeds. Follow the jump to LOW before executing the next load.':
      a[0]!==1?'At LOW, the immediate load sets ACC. Trace it before END.':
      'ACC is correct. Look for a store on the LOW path before changing memory.')
  ];
  return {trace,program};
})();
;
'use strict';

// Short, independent examples for the six Library systems questions. Only
// the last attempt per example travels in progress. Answers stay in the form.
window.G12Recall=(()=>{
  const bank=Object.freeze({...window.G12RecallOOP,...window.G12RecallLogic,...window.G12RecallAssembly});
  const outcomes=['first','assisted','tried','solution'];
  const validDay=n=>Number.isInteger(n)&&n>=0&&n<3000000;
  const solved=r=>r?.result==='first'||r?.result==='assisted';
  let dismiss;
  function stop(){dismiss?.(false);}
  function clean(input){
    const clean={};
    for(const [id,set] of Object.entries(bank)){
      if(!Object.hasOwn(input||{},id)||!Array.isArray(input[id]))continue;
      const rows=new Map();
      for(const row of input[id].slice(-set.length)){
        if(!validDay(row?.day)||!Number.isInteger(row.index)||!set[row.index]||!outcomes.includes(row.result))continue;
        const {index,day,result}=row;
        rows.delete(index);
        rows.set(index,{index,day,result});
      }
      if(rows.size)clean[id]=[...rows.values()];
    }
    return clean;
  }
  // Use structured diagnostics only. A partial teacher mark identifies
  // a topic, never a particular misconception or a failed test.
  function target(id,report){
    if(!report)return;
    if(id==='book'||id==='log'){
      const first=report.rows?.findIndex(row=>row.ok===false);
      return (id==='book'?[0,1,1,2,3]:[0,2,1,2,3])[first];
    }
    if(id==='clauses')return 3; // Only the two new facts are machine-checked.
    if(id==='rules')return report.concept==='goal'?2:report.concept==='join'?0:1;
    if(id==='trace')return report.concept==='sum'?2:report.concept==='sentinel'?1:0;
    if(id==='program'){
      const ex=report.example;
      if(!ex)return 0;
      if(ex.actualStock!==ex.expectedStock)return ex.stock===0?1:2;
      if(ex.actualResult!==ex.expectedResult)return 3;
    }
  }
  // Prefer the specific step flagged by the checker once, then rotate.
  // On a later day revisit a missed example before the next unseen one.
  function choose(size,rows,day,preferred,skip){
    const seen=rows.find(r=>r.index===preferred);
    if(Number.isInteger(preferred)&&preferred>=0&&preferred<size&&preferred!==skip&&
        (!seen||seen.day<day&&!solved(seen)))return preferred;
    const due=rows.find(r=>r.index!==skip&&!solved(r)&&r.day<day);
    if(due)return due.index;
    for(let i=0;i<size;i++)if(i!==skip&&!rows.some(r=>r.index===i))return i;
    return rows.find(r=>r.index!==skip)?.index??0;
  }
  function record(state,id,index,day,result,save){
    const original=state.g12Recall;
    const entries=clean(original);
    const rows=entries[id]||[];
    const prior=rows.find(r=>r.index===index);
    if(prior?.day>day)return false;
    // Reopening the same worked example today cannot turn a retry into
    // first-try evidence. Nor can a reveal award an independent success.
    if(prior?.day===day&&result==='first'&&prior.result!=='first')result='assisted';
    entries[id]=[...rows.filter(r=>r.index!==index),{index,day,result}];
    state.g12Recall=entries;
    try{if(save())return true;}catch{}
    if(original===undefined)delete state.g12Recall;
    else state.g12Recall=original;
    return false;
  }
  function pending(state){
    return Object.entries(clean(state.g12Recall)).flatMap(([id,rows])=>
      rows.filter(r=>!solved(r)).map(({index,day})=>({id,index,day})))
      .sort((a,b)=>a.day-b.day);
  }
  // Today offers one earlier miss. Same-day attempts remain available in
  // Mistakes without taking over the next suggestion.
  function ready(state,today){
    if(!validDay(today))return null;
    const item=pending(state).find(row=>row.day<today);
    return item?{...item,name:bank[item.id][item.index].title}:null;
  }
  function retry(launch,item,{state,save,today,add,button,refresh}){
    const current=ready(state,today());
    if(!current||current.id!==item?.id||current.index!==item.index||current.day!==item.day)return false;
    return practice(launch,{state,save,today,add,button,refresh,queue:[current],standalone:true});
  }
  function progress(state,id){
    const tried=clean(state.g12Recall)[id]||[];
    return tried.length?tried.filter(solved).length+' / '+bank[id].length+' solved':'';
  }
  function updateLinks(host,state){
    for(const el of host.querySelectorAll('[data-recall-progress]'))
      el.textContent=progress(state,el.dataset.recallProgress);
  }
  // Authored examples are also available before a first homework attempt.
  // Opening this section doesn't load a submission or look up a roster.
  function shelf(host,{state,save,today,add,button,changed}){
    const names={
      book:'Constructors and getters', log:'Validated setters',
      clauses:'Facts and clauses', rules:'Rules and goals',
      trace:'Indexed addressing', program:'Branches and stores'
    };
    const box=add(host,'details','recall-list');
    const summary=add(box,'summary');
    add(summary,'strong','','Short answer practice');
    const total=add(summary,'small');
    const menu=add(box,'div','recall-menu');
    const badges=new Map();
    function refresh(){
      const results=clean(state.g12Recall);
      let count=0;
      for(const [id,{badge,meter}] of badges){
        const n=results[id]?.filter(solved).length||0;
        badge.textContent=n+' / '+bank[id].length;
        meter.value=n;
        count+=n;
      }
      total.textContent=count?count+' / 24 solved':'24 examples';
    }
    for(const [id,name] of Object.entries(names)){
      const launch=button(menu,'','',()=>practice(launch,{state,save,today,add,button,id,standalone:true,
        refresh:()=>{refresh();changed?.();}}));
      launch.setAttribute('aria-haspopup','dialog');
      add(launch,'span','',name);
      const meter=add(launch,'progress');
      meter.max=bank[id].length;
      meter.setAttribute('aria-hidden','true');
      badges.set(id,{meter,badge:add(launch,'small')});
    }
    refresh();
    return refresh;
  }
  // A retry remains available even before teacher feedback or after the
  // homework has been corrected. Keep one short queue, separate from marks.
  function mistakes(host,{state,save,today,add,button,report,returnFocus}){
    const wrap=add(host,'div','recall-batch');
    const copy=add(wrap,'div');
    add(copy,'strong','','Quick practice');
    const caption=add(copy,'small');
    const retry=button(wrap,'small-btn','Retry',()=>{
      const queue=pending(state).slice(0,3);
      if(queue.length)practice(retry,{state,save,today,add,button,queue,refresh});
    });
    retry.setAttribute('aria-haspopup','dialog');
    function refresh(){
      const count=pending(state).length;
      wrap.hidden=!count;
      caption.textContent=count===1?'One example to revisit':count+' examples to revisit';
      retry.textContent=count>1?'Retry '+Math.min(count,3):'Retry';
      updateLinks(host,state);
      report(count>0,count);
      if(!count&&document.activeElement===retry)returnFocus();
    }
    refresh();
    return refresh;
  }
  function offer(host,q,{state,save,today,add,button,report,review,refresh}){
    const cloud=window.ClassCloud,owner=cloud?.code;
    const number=window.G12Week.items.findIndex(item=>item.id===q.id)+1;
    const set=bank[q.id];
    if(!cloud?.g12||!owner||!number||!set?.length)return;
    const preferred=target(q.id,report);
    const line=add(host,'div','recall-link');
    const launch=button(line,'','Try a similar question',()=>{
      if(owner!==cloud.code)return;
      practice(launch,{state,save,today,add,button,review,preferred,id:q.id,refresh:()=>{
        if(refresh)refresh();
        else updateLinks(host.closest('.library')||host,state);
      }});
    });
    launch.setAttribute('aria-label','Try a similar question for Q'+number);
    launch.setAttribute('aria-haspopup','dialog');
    const note=add(line,'span','',progress(state,q.id));
    note.dataset.recallProgress=q.id;
    return line;
  }
  function practice(launch,{state,save,today,add,button,review,preferred,id,queue,refresh,standalone}){
    const cloud=window.ClassCloud,owner=cloud?.code;
    const live=()=>launch.isConnected&&owner===cloud?.code&&cloud===window.ClassCloud&&
      !launch.closest('[inert],#app[hidden]');
    if(!live()||dismiss||document.querySelector('dialog[open]'))return false;
    const panel=add(document.body,'dialog','recall-panel');
    panel.setAttribute('aria-labelledby','recall-title');
    const head=add(panel,'div','profile-title');
    const label=add(head,'strong','recall-label');
    const close=button(head,'close-profiles','',()=>finish(true));
    close.setAttribute('aria-label','Close practice');
    const sheet=add(panel,'div','recall-sheet');
    const watcher=new MutationObserver(()=>{if(!live())finish(false);});
    function finish(focus,update=focus){
      if(dismiss!==finish)return;
      dismiss=null;watcher.disconnect();
      if(panel.open)panel.close();
      panel.remove();
      if(!update||!live())return;
      if(focus)launch.focus({preventScroll:true});
      refresh();
    }
    dismiss=finish;
    panel.onclose=()=>finish(true);
    watcher.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','inert']});
    function show(previous,pos=0){
      sheet.replaceChildren();
      const key=queue?queue[pos].id:id;
      const number=window.G12Week.items.findIndex(q=>q.id===key)+1;
      const set=bank[key];
      const rows=()=>clean(state.g12Recall)[key]||[];
      const index=queue?queue[pos].index:choose(set.length,rows(),today(),previous===undefined?preferred:undefined,previous);
      label.textContent=standalone&&queue?'Short answer retry':queue?'Retry '+(pos+1)+' of '+queue.length:
        standalone?'Short answer practice':'Q'+number+' · Practice only';
      const item=set[index];
      const title=add(sheet,'h2','',item.title);
      title.id='recall-title';title.tabIndex=-1;
      const progress=add(sheet,'div','recall-track');
      function updateTrack(){
        const current=rows();
        progress.replaceChildren();
        add(progress,'span','',current.filter(solved).length+' of '+set.length+' examples solved');
        const dots=add(progress,'div');
        dots.setAttribute('aria-hidden','true');
        for(let i=0;i<set.length;i++){
          const entry=current.find(r=>r.index===i);
          add(dots,'i',solved(entry)?'solved':i===index?'current':'');
        }
      }
      updateTrack();
      const prompt=add(sheet,'p','recall-prompt',item.prompt);
      prompt.id='recall-prompt';
      window.ExamLayout?.written(prompt);
      if(item.code){
        const code=add(sheet,'pre','',item.code);
        code.tabIndex=0;
      }
      const form=add(sheet,'form');
      const long=item.answer.length>25;
      const input=add(form,long?'textarea':'input');
      if(long){
        input.rows=2;
        input.onkeydown=e=>{
          if(e.key==='Enter'&&!e.isComposing){e.preventDefault();form.requestSubmit();}
        };
        input.oninput=()=>{if(input.value.includes('\n'))input.value=input.value.replace(/\n+/g,' ');};
      }
      input.setAttribute('aria-label','Your practice answer');
      input.setAttribute('aria-describedby','recall-prompt');
      input.maxLength=160;input.placeholder=item.placeholder;
      input.autocapitalize='off';input.autocomplete='off';input.spellcheck=false;
      input.setAttribute('autocorrect','off');input.enterKeyHint='go';
      const result=add(form,'div','recall-result');
      result.setAttribute('role','status');
      const actions=add(form,'div','recall-actions');
      const alert=add(form,'p','recall-warning');
      alert.setAttribute('role','status');
      let helped=false,complete=false;
      const hint=button(actions,'recall-help','Hint',help);
      const check=add(actions,'button','primary','Check');
      check.type='submit';
      function message(heading,text,kind,answer){
        result.replaceChildren();
        result.dataset.kind=kind;
        add(result,'strong','',heading);
        if(answer)add(result,'code','',answer);
        add(result,'p','',text);
      }
      function remember(outcome){
        if(!live())return;
        const ok=record(state,key,index,today(),outcome,save);
        alert.textContent=ok?'':'Practice progress could not be saved.';
        updateTrack();
        return ok;
      }
      function done(correct){
        complete=true;
        input.readOnly=true;
        const kept=remember(correct?(helped?'assisted':'first'):'solution');
        message(correct?'Correct':'Worked example',item.explain,correct?'right':'answer',correct?null:item.answer);
        if(!correct&&kept)add(result,'small','','You can retry this example in Mistakes.');
        actions.replaceChildren();
        const more=queue&&pos+1<queue.length;
        if(!queue)button(actions,'recall-help','Another example',()=>show(index));
        const text=standalone?'Done':queue?(more?'Next example':'Back to mistakes'):
          (review?'Review Q':'Back to Q')+number;
        const back=button(actions,'primary',text,()=>{
          if(more)return show(undefined,pos+1);
          const go=review&&live();
          finish(!go,true);
          if(go)review();
        });
        back.focus({preventScroll:true});
        actions.scrollIntoView({block:'nearest'});
      }
      function help(){
        if(complete||!live())return;
        if(helped)return done(false);
        helped=true;
        message('Hint',item.hint,'hint');
        hint.textContent='Show answer';
        input.focus({preventScroll:true});
        actions.scrollIntoView({block:'nearest'});
      }
      form.onsubmit=e=>{
        e.preventDefault();
        if(complete||!live())return;
        if(!input.value.trim()){input.focus();return;}
        const reply=item.check(input.value);
        if(reply.ok)return done(true);
        remember('tried');
        message('Check your answer',reply.message,'retry');
        helped=true;
        hint.textContent='Show answer';
        check.textContent='Try again';
        input.focus({preventScroll:true});
        actions.scrollIntoView({block:'nearest'});
      };
      sheet.scrollTop=0;
      title.focus({preventScroll:true});
    }
    panel.showModal();show();
    return true;
  }
  return Object.freeze({offer,shelf,stop,clean,target,choose,record,mistakes,pending,ready,retry});
})();
;
'use strict';

// Only edits not yet acknowledged by the account. A pending answer never
// becomes a submission, and is never part of a guest profile or import.
window.G12Pending=(()=>{
  const week=window.G12Week;
  const key=code=>'cs-pending-draft:'+new URL('./',location.href).pathname+':'+week.id+':'+code;
  const owner=code=>!!code&&window.ClassCloud?.g12&&window.ClassCloud.code===code;
  function clear(code){
    if(!code)return;
    try{sessionStorage.removeItem(key(code));}catch{}
  }
  function checked(data){
    if(!Number.isInteger(data?.version)||data.version<1||data.version>10||
      !(data.stamp===null||typeof data.stamp==='string'&&data.stamp.length>0&&data.stamp.length<=64)||
      !data.edits||typeof data.edits!=='object'||Array.isArray(data.edits))return null;
    const edits={};
    for(const q of week.items){
      if(!Object.hasOwn(data.edits,q.id))continue;
      if(!week.safeDraft(q.id,data.edits[q.id]))return null;
      edits[q.id]=data.edits[q.id];
    }
    if(!Object.hasOwn(edits,data.last)||typeof data.last!=='string')return null;
    return {version:data.version,stamp:data.stamp,edits,last:data.last};
  }
  function read(code){
    if(!owner(code))return null;
    try{
      const raw=sessionStorage.getItem(key(code));
      if(!raw)return null;
      const copy=raw.length<=240000&&checked(JSON.parse(raw));
      if(copy)return copy;
    }catch{}
    clear(code);
    return null;
  }
  function save(code,data){
    if(!owner(code))return false;
    try{
      const copy=checked(data);
      if(!copy)return false;
      sessionStorage.setItem(key(code),JSON.stringify(copy));
      return true;
    }catch{return false;}
  }
  // Check immutable receipts as well as the current draft. A lost response
  // must never turn an acknowledged submission into a new edit.
  function compare(copy,versions,stamp,answers){
    const submitted=versions[copy.version-1]?.answers;
    const changed=week.items.filter(({id})=>Object.hasOwn(copy.edits,id)&&
      copy.edits[id]!==answers[id]&&copy.edits[id]!==submitted?.[id]);
    return {changed,stale:copy.version!==versions.length+1||copy.stamp!==stamp};
  }
  return Object.freeze({read,save,clear,compare});
})();
;
'use strict';
window.G12Homework=(()=>{
  const week=window.G12Week,items=week.items;
  const workspace=window.HomeworkWorkspace;
  const missing=(q,text)=>window.HomeworkParts?.missing(q.id,text)||[];
  const deadline=Date.parse('2026-12-31T00:00:00+08:00');
  const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const weekOne=window.WeekOneStudent;
  const due=weekOne?.due||'Due Wed 30 Dec · 23:59 Shanghai';
  const received=v=>weekOne?'V'+v.version+' · '+weekOne.receipt(v.received):
    'V'+v.version+' received · '+date.format(new Date(v.received))+' Shanghai'+(Date.parse(v.received)>=deadline?' · Late':'');
  const score=f=>Object.values(f.marks).reduce((a,v)=>a+v,0)+' / '+week.total;
  const blank=()=>Object.fromEntries(items.map(q=>[q.id,q.starter||'']));
  const count=a=>items.filter(q=>!week.validate(q.id,a[q.id])).length;
  const checkLabels={review:'Check again',pass:'Checked',limited:'Limited check',
    unavailable:'Unavailable',stopped:'Stopped',unchecked:'Not checked'};
  function pythonStatus(result,task){
    // The worker returns named Python errors for source problems and plain
    // messages for unsupported operations. Missing results are inconclusive.
    if(result.message)return /^[A-Za-z]+Error(?:$|:)/.test(result.message)?'review':'limited';
    const rows=result.rows;
    if(!Array.isArray(rows)||rows.length!==task.tests.length||
        rows.some(row=>typeof row?.ok!=='boolean'))return 'unavailable';
    return rows.some(row=>!row.ok)?'review':'pass';
  }
  const pending=window.G12Pending;
  const hasPending=code=>!!pending.read(code);
  let dispose=null,guard=null;
  function warnOutsideHomework(event){
    if(!guard&&hasPending(window.ClassCloud.code)){event.preventDefault();event.returnValue=true;}
  }
  function stop(){dispose?.();dispose=guard=null;}
  const gaps=marks=>marks?items.filter(q=>marks[q.id]<q.marks):[];
  const questionNumber=q=>'Q'+(items.indexOf(q)+1);
  function tile(app,{add,button,open,onOverview}){
    const card=add(app,'section','week-entry library-tile'),info=add(card,'div','week-info');
    const line=add(info,'div','week-label');
    add(line,'strong','','G12 homework · Week 1');
    const status=add(line,'span','week-ok','30 marks');
    add(info,'h2','',week.title);
    const description=add(info,'p','',due);
    let target=null;
    const go=button(card,'small-btn','Open homework →',()=>open(target));
    // Guests can find the assignment while browsing G12. Its details stay
    // behind the same class sign-in prompt as the direct homework link.
    if(!window.ClassCloud?.g12)return;
    const account=window.ClassCloud.code;
    let request=0;
    async function refresh(){
      const current=++request;
      const active=()=>card.isConnected&&request===current&&window.ClassCloud?.code===account;
      if(!active())return;
      if(hasPending(account)){
        target=null;
        card.classList.add('week-draft');
        status.textContent='Unsynced';
        go.textContent='Review draft →';
        description.textContent='Check your edits in this tab before closing it.';
        onOverview?.(null);
        return;
      }
      let summary=null;
      try{
        const result=await window.ClassCloud.g12Work().overview();
        if(!active())return;
        const {version,editing,graded,marks}=result,missed=gaps(marks);
        target=null;
        card.classList.toggle('week-draft',!!editing);
        if(version&&version===graded&&missed.length){
          status.textContent=editing?'V'+(version+1)+' not submitted':score(result);
          description.textContent='V'+version+(editing?' received · '+score(result):'')+' · '+missed.length+' to review';
          go.textContent=editing?'Continue →':'Review feedback →';
          target={version,resume:true};
        }else if(editing){
          status.textContent=version?'V'+(version+1)+' not submitted':'Not submitted';
          description.textContent=version?'V'+version+' received · '+due:'Private draft · '+due;
          go.textContent='Continue →';
        }else if(version){
          status.textContent=graded===version?score(result):'Submitted';
          description.textContent=received(result);
          go.textContent=graded===version?'View feedback →':'View submission →';
        }else{
          status.textContent='30 marks';description.textContent=due;go.textContent='Open homework →';
        }
        summary=result;
      }catch{
        if(!active())return;
        card.classList.add('week-draft');
        target=null;status.textContent='Check status';go.textContent='Open homework →';
        description.textContent='Open homework to check your latest version.';
      }
      onOverview?.(summary);
    }
    refresh();
    return refresh;
  }
  function mistakes(host,{add,button,open,total,other,practice,report}){
    const group=add(host,'details','book-group library-misses');
    group.open=true;
    add(group,'summary','','Checking G12 feedback…');
    let last='';
    async function refresh(){
      try{
        const data=await window.ClassCloud.g12Work().overview();
        if(!group.isConnected||last===JSON.stringify(data))return;
        last=JSON.stringify(data);
        const {version,graded,marks}=data,missed=gaps(marks),pending=graded!==version;
        const empty=host.querySelector('.empty-book');
        if(report)report(missed.length>0,pending?0:missed.length);
        else{
          if(empty)empty.hidden=!!missed.length;
          total.textContent=(other+(pending?0:missed.length))+' to revisit';
        }
        group.replaceChildren();group.hidden=!missed.length;
        if(!missed.length)return;
        add(group,'summary','','G12 homework · '+(pending?'V'+version+' awaiting marks':missed.length+' to review'));
        for(const q of missed){
          const row=add(group,'article','mistake');
          const line=add(row,'div','book-line'),copy=add(line,'div');
          add(copy,'strong','',questionNumber(q)+' · '+q.title);
          add(copy,'span','book-date',q.topic+' · V'+graded+' · '+marks[q.id]+'\u00a0/\u00a0'+q.marks);
          const btn=button(line,'small-btn',pending?'View V'+graded:'Review',()=>open({id:q.id,version:graded,book:true}));
          btn.setAttribute('aria-label',btn.textContent+' · '+questionNumber(q)+' · '+q.title);
          if(!pending)practice?.(row,data,q);
        }
      }catch{
        if(!group.isConnected)return;
        last='';group.hidden=false;group.replaceChildren();
        const empty=host.querySelector('.empty-book');
        if(report)report(true,0);
        else{
          if(empty)empty.hidden=true;
          total.textContent=other+' to revisit';
        }
        add(group,'summary','','G12 feedback unavailable');
        button(group,'small-btn','Try again',refresh);
      }
    }
    refresh();
    return refresh;
  }
  function mount(app,{add,button,back,focus,example}){
    const code=window.ClassCloud.code;
    const root=add(app,'section','library');
    const top=add(root,'div','library-bar');
    const leave=button(top,'hw-link',focus?.book?'← Mistakes':'← Today',async()=>{
      if(await guard()&&live())back();
    });
    const status=add(top,'span','','G12 · Week 1');
    status.setAttribute('role','status');
    window.StudyDesk?.notes(top,code,'G12 · Library systems');
    const panel=add(root,'section','library-panel');
    const live=()=>root.isConnected&&window.ClassCloud.code===code;
    const title=(t,announce=true)=>{
      const h=add(panel,'h1','',t);
      h.tabIndex=-1;
      if(announce){h.focus({preventScroll:true});window.scrollTo(0,0);}
    };
    const head=t=>add(panel,'div','library-overline',t);
    const desc=t=>add(panel,'p','library-note',t);
    const action=(p,t,fn)=>button(p,'primary',t,fn);
    let api,versions=[],answers,stamp,dirty=false,busy=false,writing=null,timer,controller,conflict=false;
    let edits={},lastEdit,backupOK=true,recovering=false;
    // Only small status codes for the current editable copy. No results or
    // answer text enter recovery, account sync, submissions or history here.
    const checks=new Map();
    const backup=()=>{
      const data={version:versions.length+1,stamp,edits,last:lastEdit};
      backupOK=pending.save(code,data);
      return data;
    };
    function synced(){
      edits={};lastEdit=undefined;dirty=false;backupOK=true;
      pending.clear(code);
    }
    const latest=()=>versions.at(-1);
    const comparable=(q,text)=>q.task?text.trimEnd():text.trim();
    const changed=q=>!!latest()&&comparable(q,latest().answers[q.id])!==comparable(q,answers[q.id]);
    const same=()=>latest()&&!items.some(changed);
    const missed=()=>gaps(latest()?.feedback?.marks);
    const remaining=()=>missed().filter(q=>!changed(q)||week.validate(q.id,answers[q.id]));
    const previousReturn=v=>versions.slice(0,v.version-1).reverse().find(r=>r.feedback);
    function guide(q){
      question(items.indexOf(q),latest().version>=10);
    }
    const warn=e=>{
      if(live()&&(dirty||busy||hasPending(code))){e.preventDefault();e.returnValue=true;}
    };
    function cancel(){controller?.abort();controller=null;}
    // Poll only the outstanding return, never answers or drafts. Don't
    // replace a question, a history comparison or a keyboard interaction.
    let watch=null;
    function stopWatching(){clearTimeout(watch?.timer);watch=null;}
    function watchReceipt(v){
      const job=watch={timer:null,checking:false,until:Date.now()+15*60000};
      const idle=()=>!document.hidden&&navigator.onLine!==false&&!dirty&&!busy&&
        !panel.querySelector('details[open]')&&!panel.contains(document.activeElement?.closest('button,summary'))&&
        !document.querySelector('dialog[open]')&&window.getSelection()?.isCollapsed!==false;
      job.check=async()=>{
        if(watch!==job||job.checking)return;
        clearTimeout(job.timer);
        job.checking=true;
        try{
          if(!idle()||!live())return;
          const feedback=await api.feedback(v.version);
          if(!feedback||watch!==job||!idle()||!live())return;
          v.feedback=feedback;
          summary(false,true);
          notify('Teacher feedback received');
        }catch{/* A missed check never invalidates an existing receipt. */}
        finally{
          job.checking=false;
          if(watch===job&&!document.hidden&&Date.now()<job.until)job.timer=setTimeout(job.check,60000);
        }
      };
      job.timer=setTimeout(job.check,60000);
    }
    function onHide(){
      if(document.hidden&&dirty)flush();
      if(document.hidden)clearTimeout(watch?.timer);
      else if(watch){watch.until=Date.now()+15*60000;watch.check();}
    }
    window.removeEventListener('beforeunload',warnOutsideHomework);
    window.addEventListener('beforeunload',warn);
    document.addEventListener('visibilitychange',onHide);
    guard=async signingOut=>{
      if(busy)return false;
      if(dirty&&!recovering)await flush();
      if(!dirty&&!hasPending(code))return true;
      if(!backupOK)return window.confirm('This tab could not keep a backup. Leave and lose unsaved answers?');
      if(signingOut)return true; // The account menu confirms disposal separately.
      return window.confirm('These edits are only in this tab. Leave homework and keep them here for later?');
    };
    dispose=()=>{
      clearTimeout(timer);stopWatching();cancel();checks.clear();
      window.removeEventListener('beforeunload',warn);
      if(hasPending(code))window.addEventListener('beforeunload',warnOutsideHomework);
      document.removeEventListener('visibilitychange',onHide);
    };
    const notify=(message,error=false)=>{
      status.textContent=message;status.classList.toggle('library-error',error);
    };
    function failed(e){
      conflict=e?.code==='conflict';
      if(conflict){
        notify('Another device saved a different copy. ',true);
        button(status,'hw-link','Compare answers',()=>load(backup()));
      }else if(e?.message==='Please sign in again.'&&backupOK){
        notify('Session ended. Sign in again in this tab to recover your edits. ',true);
        button(status,'hw-link','Sign in again',()=>{
          window.ClassCloud.logout();location.reload();
        });
      }else{
        notify(backupOK?'Unsynced · Keep this tab open. ':'No backup · Keep this page open. ',true);
        button(status,'hw-link','Retry',flush);
      }
    }
    async function flush(){
      clearTimeout(timer);
      if(conflict||recovering)return false;
      if(writing)return writing;
      if(!dirty)return true;
      writing=(async()=>{
        try{
          while(dirty){
            const copy={...answers};
            notify(backupOK?'Saving draft…':'Saving · Keep this page open.',!backupOK);
            stamp=await api.save(versions.length+1,copy,stamp);
            if(!live())return false;
            // A second keystroke may have arrived while this save was in flight.
            for(const {id} of items)if(copy[id]===answers[id])delete edits[id];
            dirty=Object.keys(edits).length>0;
            if(dirty){
              if(!Object.hasOwn(edits,lastEdit))lastEdit=Object.keys(edits)[0];
              backup();
            }else synced();
          }
          notify('Draft saved to your account');
          return true;
        }catch(e){failed(e);return false;}
        finally{writing=null;}
      })();
      return writing;
    }
    function page(){
      stopWatching();panel.replaceChildren();cancel();
    }
    function copyOf(v){
      const details=add(panel,'details','library-copy');
      add(details,'summary','',received(v)+(v.feedback?' · '+score(v.feedback):''));
      if(v.feedback)add(details,'p','library-prompt',v.feedback.comment);
      for(const [i,q] of items.entries()){
        add(details,'strong','',(i+1)+'. '+q.title+(v.feedback?' · '+v.feedback.marks[q.id]+' / '+q.marks:''));
        if(v.feedback?.notes?.[q.id])add(details,'p','library-prompt',v.feedback.notes[q.id]);
        add(details,'pre','',v.answers[q.id]);
      }
    }
    function summary(editing=false,background=false){
      page();
      const v=latest(),draft=editing||stamp||dirty;
      const locked=!!v&&!draft;
      head('G12  /  Week 1   ·   '+week.total+' marks');
      title(week.title,!background);
      desc(week.minutes+' min · '+due);
      if(v){
        const receipt=add(panel,'div','library-received');
        add(receipt,'strong','',received(v));
        const timing=weekOne?.notice('g12',versions);
        if(timing)add(receipt,'p','library-prompt',timing);
        if(v.feedback){
          add(receipt,'p','library-prompt','Teacher feedback · '+score(v.feedback)+'\n'+v.feedback.comment);
          const previous=previousReturn(v);
          if(previous){
            const gains=gaps(previous.feedback.marks).filter(q=>v.feedback.marks[q.id]===q.marks);
            if(gains.length)add(receipt,'strong','library-gain','Now at full marks · '+gains.map(questionNumber).join(', '));
          }
        }else{
          add(receipt,'div','','Waiting for teacher feedback');
          if(locked)watchReceipt(v);
        }
        if(!locked)add(receipt,'p','','Your edits will become V'+(v.version+1)+' only after you submit again.');
      }else desc('Leave names and contact details out of your answers. A saved draft is private until you submit.');
      const ready=count(answers),first=items.findIndex(q=>week.validate(q.id,answers[q.id]));
      const partial=items.filter(q=>!week.validate(q.id,answers[q.id])&&missing(q,answers[q.id]).length);
      const omissions=partial.map(q=>questionNumber(q)+' '+missing(q,answers[q.id]).join(', ')).join(' · ');
      let preview;
      const review=()=>{
        if(!preview)return submit();
        preview.open=true;
        preview.querySelector('summary').focus();
        preview.scrollIntoView({block:'start'});
      };
      const left=remaining(),fixes=missed(),next=left[0],canRevise=v&&v.version<10;
      const bar=add(panel,'div','library-actions');
      if(locked){
        if(canRevise&&next){
          action(bar,'Revise '+questionNumber(next)+' →',()=>guide(next));
          add(bar,'span','',left.length+' to review');
        }
        if(canRevise)button(bar,'small-btn','Edit and resubmit',()=>summary(true));
        else desc('All ten versions have been submitted.');
      }else if(first>=0){
        const message=week.validate(items[first].id,answers[items[first].id]);
        action(bar,draft?(v?'Continue · Q'+(first+1):'Continue →'):'Start homework →',()=>question(first));
        add(bar,'span','',(ready-partial.length)+' / '+items.length+' answered');
        if(draft&&items[first].starter&&answers[items[first].id].trim())desc('Q'+(first+1)+' · '+message);
      }else if(canRevise&&next){
        action(bar,'Continue · '+questionNumber(next),()=>guide(next));
        add(bar,'span','',(fixes.length-left.length)+' / '+fixes.length+' revised');
        if(!same())button(bar,'small-btn','Submit V'+(v.version+1),review);
      }else if(!same()){
        action(bar,workspace?'Review & submit':v?'Submit V'+(v.version+1):'Submit homework',review);
        add(bar,'span','',v?items.filter(changed).length+' changed · Review below':partial.length?
          'Check the missing parts below':'6 / 6 answered · Review below');
      }else add(bar,'span','','Change an answer before submitting another version.');
      if(!locked&&partial.length){
        const warn=add(panel,'div','hw-omissions');
        add(warn,'span','','Check missing parts · '+omissions);
        button(warn,'hw-link','Go to '+questionNumber(partial[0]),()=>question(items.indexOf(partial[0])));
      }
      // New submissions can check all answered rows. On a revision, keep
      // teacher marks on unchanged answers unless explicitly checked again.
      const visibleChecks=new Map();
      if(!locked)for(const q of items){
        if(week.validate(q.id,answers[q.id])||(v&&!changed(q)&&!checks.has(q.id)))continue;
        visibleChecks.set(q.id,checks.get(q.id)||'unchecked');
      }
      if(visibleChecks.size){
        const states=[...visibleChecks.values()];
        const review=states.filter(s=>s==='review').length;
        const unchecked=states.filter(s=>s==='unchecked').length;
        const box=add(panel,'div','library-check-summary');
        add(box,'strong','','Optional checks'+(review?' · '+review+' to review':'')+
          (unchecked?' · '+unchecked+' not run':''));
        add(box,'div','','Checks cover selected parts during this visit. You can submit without them.');
      }
      let topic;
      for(const [i,q] of items.entries()){
        if(topic!==q.topic)add(panel,'h2','',topic=q.topic);
        const done=!week.validate(q.id,answers[q.id]);
        const gap=fixes.includes(q);
        const row=button(panel,'library-row'+(gap?' library-gap':''),'',()=>question(i,locked&&(!canRevise||!gap)));
        add(row,'span','',(i+1)+'. '+q.title);
        const progress=!locked&&partial.includes(q)?'Partly answered':!done&&v?'Incomplete':changed(q)?'Edited':v?.feedback?v.feedback.marks[q.id]+' / '+q.marks:
          done?'Answered':q.marks+' marks';
        const check=visibleChecks.get(q.id);
        if(check){
          const side=add(row,'span','library-check-state');
          if(v||partial.includes(q))add(side,'small','',progress);
          add(side,'span','check-'+check,checkLabels[check]+'  ›');
        }else add(row,'small','',progress+'  ›');
        if(done&&!partial.includes(q))row.classList.add('answered');
      }
      if(!locked&&ready&&workspace){
        preview=workspace.preview({panel,add,entries:items.map(q=>({
          title:questionNumber(q)+' · '+q.title,text:answers[q.id]===q.starter?'':answers[q.id]
        }))});
        if(ready===items.length&&!same()){
          if(omissions)add(preview,'p','hw-omissions','Check missing parts · '+omissions);
          if(weekOne)add(preview,'p','library-note','Only submitted versions count. Late submissions are accepted and marked late.');
          const confirm=add(preview,'div','library-actions');
          action(confirm,'Confirm submission · V'+(versions.length+1),submit);
          button(confirm,'hw-link','Keep editing',()=>{preview.open=false;bar.scrollIntoView({block:'nearest'});});
        }
      }
      if(locked&&canRevise&&v.feedback)button(panel,'hw-link',next?'Edit any answer':'Edit and resubmit',()=>summary(true));
      if(v){
        add(panel,'h2','','Submission history');
        for(const saved of versions.slice().reverse())copyOf(saved);
      }
      if(!locked&&ready===items.length&&!same())desc('Only your teacher receives your submitted work. You can edit it and submit a new version.');
    }
    async function submit(){
      if(busy||conflict||same()||count(answers)!==items.length)return;
      busy=true;panel.inert=true;leave.disabled=true;
      try{
        if(!await flush()||!live())return;
        notify('Submitting…');
        const saved=await api.submit(versions.length+1,{...answers},stamp);
        versions.push(saved);stamp=null;synced();checks.clear();
        notify('Submitted');
        if(live())summary();
      }catch(e){
        if(e.code==='conflict'){
          const prior=latest()?.answers||blank();
          for(const {id} of items){
            if(answers[id]!==prior[id]){edits[id]=answers[id];lastEdit=id;}
          }
          if(lastEdit){dirty=true;backup();}
          failed(e);
        }
        else notify('No receipt yet. Try Submit again to check your version.');
      }finally{busy=false;panel.inert=false;leave.disabled=false;}
    }
    function guidance(q,v,locked,historical){
      const box=add(panel,'div','library-guidance');
      const mark=v.feedback.marks[q.id],note=v.feedback.notes?.[q.id];
      const line=add(box,'div','library-guide-line');
      add(line,'strong','','V'+v.version+' feedback · '+mark+' / '+q.marks);
      if(historical)add(line,'span','','Earlier submission · Read only');
      else if(!locked)add(line,'span','','Editing V'+(v.version+1));
      if(note)add(box,'p','library-prompt',note);
      if(!note&&mark<q.marks){
        const cue={
          book:'Do two Book objects keep their own values? Run Check code after changing the constructor.',
          log:'Check the first page, the final page and a rejected update after a successful one.',
          clauses:'Count whole clauses first. Separate the predicate name from its arguments.',
          rules:'Trace one possible match through every condition in your rule.',
          trace:'For each load, write the index and the address before updating the accumulator.',
          program:'Trace both zero and positive stock. Try both possible values of the previous result.'
        };
        add(box,'p','library-prompt','Self-check · '+cue[q.id]);
      }
      if(v.feedback.comment){
        const target=add(box,'details');
        add(target,'summary','','Overall feedback');
        if(!note)target.open=true;
        add(target,'p','library-prompt',v.feedback.comment);
      }
      if(!locked){
        const details=add(box,'details');
        add(details,'summary','','View V'+v.version+' answer');
        add(details,'pre','',v.answers[q.id]);
      }
      if(!historical&&mark<q.marks)return example?.(box,q);
    }
    function question(i,locked=false,prior=null){
      page();
      const q=items[i],v=prior||latest(),guided=!locked&&missed().includes(q);
      head('Question '+(i+1)+' of 6   /   '+q.topic+'   ·   '+q.marks+' marks');
      title(q.title);
      const refresh=workspace?.header({panel,items,index:i,add,button,
        progress:item=>week.validate(item.id,answers[item.id])?'Unanswered':
          missing(item,answers[item.id]).length?'Partly answered':'Answered',
        go:prior||guided||locked?null:n=>{flush();question(n);}
      });
      const feedbackLink=v?.feedback&&guidance(q,v,locked,!!prior);
      const grid=add(panel,'div','library-grid'),left=add(grid,'div'),right=add(grid,'div');
      if(workspace)workspace.reading({q,left,right,add,button});
      else{
        add(left,'p','library-prompt',q.prompt);
        if(q.code)add(left,'pre','',q.code);
      }
      const label=add(right,'label','',locked?'Submitted answer · V'+v.version:v?'Your revised answer':q.task?'Your Python class':'Your answer');
      if(locked){
        add(right,'pre','',v.answers[q.id]);
      }else{
        const numbered=q.task||q.id==='program';
        const editor=numbered?add(right,'div','library-editor'):right;
        const input=add(editor,'textarea');
        input.id='library-answer';label.htmlFor=input.id;
        input.autocapitalize='off';input.autocomplete='off';input.spellcheck=false;input.setAttribute('autocorrect','off');
        input.rows=q.task?18:q.id==='program'?14:10;input.maxLength=week.limit;
        input.placeholder=q.placeholder||'';input.value=answers[q.id];
        if(numbered)input.wrap='off';
        const controls=add(right,'div','library-actions');
        const result=add(right,'div','library-result');
        result.setAttribute('role','status');
        function checked(status,report){
          checks.set(q.id,status);
          const practice=status==='review'&&example?.(result,q,{report});
          if(feedbackLink)feedbackLink.hidden=!!practice;
        }
        function update(){
          if(feedbackLink)feedbackLink.hidden=false;
          checks.delete(q.id);
          answers[q.id]=input.value;dirty=true;
          refresh?.();
          edits[q.id]=input.value;lastEdit=q.id;backup();
          result.replaceChildren();clearTimeout(timer);
          if(!conflict){
            notify(backupOK?'Saving…':'No backup · Keep this page open.',!backupOK);
            timer=setTimeout(flush,700);
          }
        }
        input.oninput=update;
        if(numbered){
          const numbers=add(editor,'div','library-lines');
          numbers.setAttribute('aria-hidden','true');
          const sync=()=>{numbers.scrollTop=input.scrollTop;};
          const lines=()=>{
            numbers.textContent=input.value.split('\n').map((_,index)=>index+1).join('\n');
            sync();
          };
          input.addEventListener('scroll',sync);
          input.addEventListener('input',lines);
          lines();
        }
        if(q.task){
          const task=window.OOPTasks.find(t=>t.id===q.task);
          const coach=window.CodeCoach.create({input,report:result,task,add,button,homework:true});
          const run=button(controls,'small-btn','Check code',async()=>{
            if(controller){controller.abort();return;}
            const control=controller=new AbortController();
            checks.delete(q.id);
            if(feedbackLink)feedbackLink.hidden=false;
            control.signal.addEventListener('abort',()=>checks.set(q.id,'stopped'),{once:true});
            input.readOnly=true;indent.disabled=true;run.textContent='Stop';
            const show=text=>{result.textContent=text;};
            try{
              const r=await window.PythonPractice.run(input.value,task.tests.map(t=>t.code),control.signal,show);
              if(controller!==control||!live())return;
              if(control.signal.aborted){show('Stopped');return;}
              coach.display(r);
              checked(pythonStatus(r,task),r);
              result.scrollIntoView({block:'nearest'});
            }catch(e){
              if(controller!==control||!live())return;
              if(!control.signal.aborted)checks.set(q.id,'unavailable');
              show(control.signal.aborted?'Stopped':e.message);
            }
            finally{
              if(controller===control)controller=null;
              input.readOnly=false;run.textContent='Check code';indent.disabled=false;
            }
          });
          const indent=button(controls,'hw-link','Indent',window.CodeCoach.bindEditor(input,()=>run.click()));
        }else{
          const lineLink=workspace?.editor({q,input,label,right,add,button,onSwitch:()=>{
            result.replaceChildren();
            if(feedbackLink)feedbackLink.hidden=false;
          }});
          window.G12Checks.mount(q,{input,controls,result,add,button,lineLink,onCheck:checked});
        }
      }
      const nav=add(panel,'div','library-nav');
      if(prior){
        action(nav,'View latest submission',()=>summary());
        return;
      }
      button(nav,'hw-link','All questions',()=>{flush();summary(!locked);});
      if(guided){
        const next=remaining().find(t=>items.indexOf(t)>i);
        action(nav,next?'Next · '+questionNumber(next)+' →':'Review changes',()=>{
          flush();if(next)guide(next);else summary(true);
        });
        return;
      }
      if(i)button(nav,'hw-link','Previous',()=>{flush();question(i-1,locked);});
      action(nav,i===items.length-1?(locked?'Done':'Review answers'):'Next →',()=>{
        flush();if(i===items.length-1)summary(!locked);else question(i+1,locked);
      });
    }
    if(!window.ClassCloud.g12){
      head('G12   /   Week 1');
      title(week.title);
      desc('Python OOP · Declarative programming · Assembly language');
      desc(week.minutes+' min · '+week.total+' marks · '+due);
      if(window.ClassCloud.code)desc('This homework is for G12. Sign out and use the G12 code from your teacher.');
      else action(panel,'Sign in to start',()=>document.getElementById('profile').click());
      return;
    }
    function review(copy,changes){
      const {changed,stale}=changes;
      const canSave=versions.length<10;
      recovering=true;
      page();notify('Unsynced · This tab only',true);
      head(week.title+'   /   Week 1');
      title(stale?'Compare your answers':'Recover your draft');
      desc(!canSave?'All ten versions have been submitted. Copy any text you need before discarding these edits.':
        stale?'Your account changed. Choose which edits to keep from this tab. Other answers will stay as they are in your account.':
        'This tab has unsaved work. Restore it to your private draft and continue where you left off.');
      const selected=new Set(stale?[]:changed);
      const label=()=>changed.length===1?'Restore answer':'Restore draft';
      let restore;
      for(const q of changed){
        const row=add(panel,'details','library-copy library-compare');
        row.open=stale&&q===changed[0];
        add(row,'summary','',questionNumber(q)+' · '+q.title);
        const grid=add(row,'div','library-grid');
        for(const [from,text] of [['Account',answers[q.id]],['This tab',copy.edits[q.id]]]){
          const col=add(grid,'div');
          add(col,'strong','',from);
          add(col,'pre','',text||'(Empty answer)');
        }
        if(stale&&canSave){
          const choice=add(row,'label');
          const check=add(choice,'input');
          check.type='checkbox';
          add(choice,'span','','Keep '+questionNumber(q)+' from this tab');
          check.onchange=()=>{
            if(check.checked)selected.add(q);else selected.delete(q);
            restore.disabled=!selected.size;
          };
        }
      }
      const bar=add(panel,'div','library-actions');
      if(canSave){
        restore=action(bar,stale?'Save selected edits':label(),()=>{
          if(!selected.size||!live())return;
          if(stale&&!window.confirm('Save '+[...selected].map(questionNumber).join(', ')+
            ' to your private draft? Unselected edits from this tab will be discarded.'))return;
          edits={};
          for(const {id} of selected)answers[id]=edits[id]=copy.edits[id];
          lastEdit=Object.hasOwn(edits,copy.last)?copy.last:[...selected][0].id;
          dirty=true;recovering=conflict=false;backup();
          question(items.findIndex(q=>q.id===lastEdit));
          flush();
        });
        restore.disabled=!selected.size;
      }
      button(bar,'hw-link','Discard tab edits',()=>{
        if(!window.confirm('Discard the unsynced answers in this tab? Your account will stay unchanged.'))return;
        synced();recovering=conflict=false;notify(stamp?'Draft saved to your account':'G12 · Week 1');
        summary();
      });
      if(canSave)desc('Restoring a draft will not submit it to your teacher.');
    }
    async function load(copy=pending.read(code)){
      page();checks.clear();desc('Opening homework…');notify('G12 · Week 1');
      recovering=!!copy;
      try{
        api=window.ClassCloud.g12Work();
        const data=await api.load();
        if(!live())return;
        versions=data.versions;
        answers={...(data.draft?.answers||latest()?.answers||blank())};
        stamp=data.draft?.stamp||null;
        if(copy){
          const changes=pending.compare(copy,versions,stamp,answers);
          if(changes.changed.length)return review(copy,changes);
          synced();recovering=conflict=false;
        }
        if(stamp)notify('Draft saved to your account');
        if(focus?.version){
          const record=versions.find(v=>v.version===focus.version);
          const q=focus.resume?remaining()[0]:items.find(t=>t.id===focus.id);
          if(record&&q&&gaps(record.feedback?.marks).includes(q)){
            if(record!==latest())return question(items.indexOf(q),true,record);
            return guide(q);
          }
        }
        summary();
      }catch(e){
        if(!live())return;
        page();desc('Could not check your latest work. Check your connection or sign in again.');
        if(copy)desc('Your unsynced edits are in this tab. Keep it open.');
        if(e?.message==='Please sign in again.'&&backupOK)failed(e);
        else button(panel,'small-btn','Try again',()=>load(copy));
      }
    }
    load();
  }
  return {mount,tile,mistakes,stop,hasPending,clearPending:pending.clear,
    get active(){return !!guard;},prepareLeave:signingOut=>guard?.(signingOut)??true};
})();
;
'use strict';

// An optional collection. Published IDs do not share the numbered lesson
// slots. The synced record contains a date and a review stage, never text.
window.PaperCardShelf=(()=>{
  const intervals=[1,1,3,7,14];
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const chapterOf=card=>card.id.slice(3,5);
  const count=n=>n+(n===1?' card':' cards');
  const roundSize=4;
  let dispose;
  function stop(){dispose?.();dispose=null;}

  function prior(state,id){
    const row=state.paperCards?.[id];
    return row&&natural(row.day)&&natural(row.stage)&&natural(row.due)&&row.due>row.day&&
      row.due-row.day<=intervals[row.stage]?row:null;
  }
  function plan(cards,state,day,chapter){
    const ready=[],waiting=[],fresh=[];
    for(const card of cards){
      if(chapter!=='all'&&chapterOf(card)!==chapter)continue;
      const row=prior(state,card.id);
      if(!row)fresh.push(card);
      else if(row.due<=day)ready.push(card);
      else waiting.push(card);
    }
    const byDate=(a,b)=>prior(state,a.id).due-prior(state,b.id).due;
    const remaining=ready.sort(byDate).concat(fresh);
    return {due:ready.length,fresh:fresh.length,remaining:remaining.length,
      batch:(remaining.length?remaining:waiting.sort(byDate)).slice(0,roundSize)};
  }
  function rate(state,id,day,known,save){
    const previous=prior(state,id);
    if(!natural(day)||day<previous?.day)return false;
    const early=previous&&day<previous.due;
    const stage=known?previous?.stage?Math.min(4,previous.stage+Number(!early)):1:0;
    const due=known&&early?previous.due:day+intervals[stage];
    const original=state.paperCards;
    state.paperCards={...original,[id]:{day,stage,due}};
    try{if(save())return true;}catch{}
    if(original===undefined)delete state.paperCards;
    else state.paperCards=original;
    return false;
  }

  // Use plain text throughout. Keep a table in its own scrollable area so
  // wide columns cannot move the controls or the surrounding page sideways.
  function answer(host,back,add){
    const note=back.search(/\n\s*\n(?=Exam note:)/i);
    if(note>0){
      const extra=back.slice(note).trim().replace(/^Exam note:\s*/i,'');
      textBlock(host,back.slice(0,note),add);
      const details=add(host,'details');
      add(details,'summary','','Exam note');
      textBlock(details,extra,add);
    }else textBlock(host,back,add);
  }
  function textBlock(host,back,add){
    const groups=[];
    for(const line of back.split(/\r?\n/)){
      const table=/^\s*\|.*\|\s*$/.test(line);
      if(groups.at(-1)?.table!==table)groups.push({table,lines:[]});
      groups.at(-1).lines.push(line);
    }
    for(const group of groups){
      const text=group.lines.join('\n').trimEnd();
      if(!text)continue;
      if(group.table){
        const pre=add(host,'pre','',text);
        pre.tabIndex=0;
        pre.setAttribute('aria-label','Table in the answer');
      }else add(host,'p','',text);
    }
  }
  function mount(host,{add,button,state,save,today,report,when,returnFocus}){
    stop();
    const cloud=window.ClassCloud,owner=cloud?.code;
    // Mistakes is account-wide, including when the learner browses Chapter 1.
    // Only look up a publication when an Again rating could appear here.
    const book=typeof report==='function';
    const needsRetry=id=>prior(state,id)?.stage===0;
    const relevant=()=>book||state.chapter===3;
    if(!owner||!cloud.g12||!relevant()||typeof cloud.paperCards!=='function'||
        (book&&!Object.keys(state.paperCards||{}).some(needsRetry))){
      if(book)report(false,0);
      return;
    }
    const wrap=add(host,'div',book?'paper-shelf-book':'paper-shelf');
    function byline(parent){
      if(window.PaperCardPack?.author)add(parent,'small','paper-card-credit','Cards by '+window.PaperCardPack.author);
    }
    wrap.hidden=true;
    let active=true,dialog,open,observer,paused,chapter='all',topic='';
    let busy=false,stamp=0,refresh=false,requested=false;
    const live=()=>active&&wrap.isConnected&&relevant()&&cloud===window.ClassCloud&&
      cloud.g12&&owner===cloud.code&&!wrap.closest('[inert],#app[hidden]');
    function close(){
      observer?.disconnect();
      observer=null;
      if(dialog?.open)dialog.close();
      dialog?.remove();dialog=null;
    }
    const visibility=()=>{
      if(!guard())return;
      if(document.hidden){refresh=true;requested=false;}
      else if(!dialog)load();
    };
    document.addEventListener('visibilitychange',visibility);
    dispose=()=>{
      active=false;
      document.removeEventListener('visibilitychange',visibility);
      close();wrap.remove();
    };
    function guard(){
      if(live())return true;
      if(active)stop();
      return false;
    }
    function summary(cards){
      const next=plan(cards,state,today(),'all');
      const label=paused? 'Resume · '+count(paused.batch.length-paused.pos)+' left':
        next.due?count(next.due)+' due':next.fresh?next.fresh+' new':'Caught up';
      open.replaceChildren();
      const name=add(open,'span','paper-shelf-name');
      add(name,'strong','','Class flashcards');
      add(name,'small','','Paper 3 · '+count(cards.length)+' · '+label);
      byline(name);
      add(open,'span','paper-shelf-arrow','›').setAttribute('aria-hidden','true');
    }
    // Derive rows from the current teacher selection, never from an ID or
    // card text held by the profile. Recheck before reopening a specific card.
    let group,lastRows;
    function mistakes(cards,focusId){
      const rows=cards.filter(c=>needsRetry(c.id))
        .sort((a,b)=>prior(state,a.id).due-prior(state,b.id).due);
      // Stable IDs refer to immutable cards. Keep focus and the open state
      // across refreshes that leave the same prompts and dates in place.
      const key=today()+'|'+rows.map(c=>c.id+'-'+prior(state,c.id).due).join('|');
      if(lastRows===key)return;
      lastRows=key;
      const expanded=group?.open??true;
      wrap.replaceChildren();
      wrap.hidden=!rows.length;
      report(!!rows.length,rows.length);
      if(!rows.length){
        if(focusId)returnFocus?.();
        return;
      }
      group=add(wrap,'details','book-group paper-card-misses');
      group.open=expanded;
      const heading=add(group,'summary','','Class flashcards · '+rows.length+' to recall');
      byline(group);
      let target;
      for(const card of rows){
        const row=add(group,'article','mistake memory-miss');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',card.front);
        add(copy,'span','book-date','Ch. '+chapterOf(card)+' · '+when(prior(state,card.id).due));
        const retry=button(line,'small-btn','Recall',()=>load(card.id));
        retry.setAttribute('aria-label','Recall · '+card.front);
        retry.setAttribute('aria-haspopup','dialog');
        if(card.id===focusId)target=retry;
      }
      if(focusId)(target||heading).focus({preventScroll:true});
    }
    function study(cards,selected){
      if(!guard()||dialog)return;
      const chapters=[...new Set(cards.map(chapterOf))].sort();
      if(!chapters.includes(chapter))chapter='all';
      if(selected||chapter==='all'||!cards.some(c=>chapterOf(c)===chapter&&c.topic===topic))topic='';
      if(paused?.day!==today()||selected)paused=null;
      const panel=dialog=add(wrap,'dialog','paper-shelf-dialog');
      panel.setAttribute('aria-labelledby','paper-shelf-title');
      const header=add(panel,'div','profile-title');
      add(header,'h2','','Class flashcards').id='paper-shelf-title';
      const dismiss=button(header,'close-profiles','',()=>panel.close());
      dismiss.setAttribute('aria-label','Close class flashcards');
      byline(panel);
      const bar=add(panel,'div','paper-shelf-bar');
      if(selected)add(bar,'span','','From Mistakes');
      else{
        const filter=add(bar,'select','paper-shelf-filter');
        filter.setAttribute('aria-label','Choose a chapter');
        add(filter,'option','','All chapters').value='all';
        for(const c of chapters)add(filter,'option','','Chapter '+c).value=c;
        filter.value=chapter;
        // Build choices solely from the teacher's current publication.
        const topics=add(bar,'select','paper-shelf-topics');
        topics.setAttribute('aria-label','Choose a topic');
        function updateTopics(){
          const names=new Set(cards.filter(c=>chapterOf(c)===chapter).map(c=>c.topic));
          topics.replaceChildren();
          add(topics,'option','','All topics').value='';
          for(const name of names)add(topics,'option','',name).value=name;
          topics.hidden=names.size<2;
          topics.value=topic;
        }
        filter.onchange=()=>{
          if(!guard()||dialog!==panel)return;
          chapter=filter.value;topic='';paused=null;updateTopics();show();
        };
        topics.onchange=()=>{
          if(!guard()||dialog!==panel)return;
          topic=topics.value;paused=null;show();
        };
        updateTopics();
      }
      const tracker=add(bar,'span');
      const body=add(panel,'div','paper-shelf-body');
      const tools=add(panel,'div','paper-shelf-tools');
      const status=add(panel,'p','paper-shelf-alert');
      status.setAttribute('role','alert');
      function show(batch){
        if(!guard()||dialog!==panel)return;
        const day=today();
        const pool=selected?[selected]:topic?cards.filter(c=>c.topic===topic):cards;
        const next=plan(pool,state,day,chapter);
        if(batch||!paused)paused={batch:batch||next.batch,day,pos:0,again:[],early:!batch&&!next.remaining};
        const current=paused;
        body.replaceChildren();tools.replaceChildren();status.textContent='';
        const activeView=()=>guard()&&dialog===panel&&panel.open;
        const focus=node=>{node.tabIndex=-1;node.focus({preventScroll:true});body.scrollTop=0;};
        if(current.pos===current.batch.length){
          paused=null;
          const n=current.batch.length,missed=current.again;
          tracker.textContent=n+' / '+n;
          if(selected){
            const title=add(body,'h3','',missed.length?'Try again tomorrow':'Card recalled');
            add(body,'p','',missed.length?'This card stays in Mistakes.':'Removed from Mistakes. Your next review is tomorrow.');
            button(tools,'primary','Back to mistakes',()=>panel.close());
            focus(title);
            return;
          }
          const title=add(body,'h3','','Round complete');
          add(body,'p','','Got it · '+(n-missed.length)+'   /   Again · '+missed.length);
          if(missed.length){
            add(body,'p','','Cards marked Again return tomorrow.');
            button(tools,'primary','Retry '+count(missed.length),()=>show(missed));
          }else if(next.remaining){
            button(tools,'primary','Next '+count(next.batch.length),()=>show(next.batch));
          }else{
            add(body,'p','','You’re caught up. You can revisit these cards any time.');
            button(tools,'primary','Done',()=>panel.close());
          }
          focus(title);
          return;
        }
        const card=current.batch[current.pos];
        tracker.textContent=(current.pos+1)+' / '+current.batch.length;
        add(body,'p','paper-shelf-topic',card.topic);
        const front=add(body,'h3','',card.front);
        add(body,'p','paper-shelf-note',current.early?'Extra practice · Got it keeps your review date.':'Try to recall the answer before you check.');
        const flip=button(tools,'primary','Show answer',()=>{
          if(!activeView()||!flip.isConnected)return;
          tools.replaceChildren();body.lastChild.remove();
          const reply=add(body,'section','paper-shelf-answer');
          const marker=add(reply,'strong','','Answer');
          answer(reply,card.back,add);
          function choice(label,known){
            const btn=button(tools,known?'primary':'secondary',label,()=>{
              if(!activeView()||!btn.isConnected)return;
              if(!rate(state,card.id,today(),known,save)){
                status.textContent='Rating not saved. Check the date or close this window to check account sync.';
                return;
              }
              if(!known)current.again.push(card);
              current.pos++;
              show();
            });
          }
          choice('Again',false);choice('Got it',true);
          focus(marker);
          if(marker.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom-48)
            body.scrollTop=reply.offsetTop-body.offsetTop;
        });
        focus(front);
      }
      panel.onclose=()=>{
        if(dialog!==panel)return;
        close();
        if(!guard())return;
        if(selected){
          paused=null;
          mistakes(cards,selected.id);
        }else{
          if(!paused){chapter='all';topic='';}
          summary(cards);
          open.focus({preventScroll:true});
        }
        if(refresh&&!document.hidden)load();
      };
      observer=new MutationObserver(guard);
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','inert']});
      panel.showModal();show();
    }
    // Revalidate idle decks and returns to this tab without polling or
    // replacing a learner's answer while a short round is open.
    async function load(launch=false){
      if(!guard()||dialog)return;
      requested||=launch;
      if(busy)return;
      busy=true;
      refresh=false;
      wrap.setAttribute('aria-busy','true');
      try{
        const {cards}=await cloud.paperCards();
        if(!guard())return;
        if(book){
          const target=requested&&cards.find(c=>c.id===requested&&needsRetry(c.id));
          mistakes(cards,requested);
          if(target&&!document.hidden&&!document.querySelector('dialog[open]'))study(cards,target);
          return;
        }
        stamp=Date.now();
        const ids=new Set(cards.map(c=>c.id));
        if(paused&&(paused.day!==today()||paused.batch.some(c=>!ids.has(c.id)))){
          paused=null;chapter='all';topic='';
        }
        if(!cards.length){wrap.hidden=true;wrap.replaceChildren();return;}
        wrap.hidden=false;
        if(!open?.isConnected){
          wrap.replaceChildren();
          open=button(wrap,'paper-shelf-open','',()=>{});
        }
        open.onclick=()=>{
          if(!guard())return;
          if(busy||refresh||Date.now()-stamp>60000)return load(true);
          study(cards);
        };
        open.setAttribute('aria-haspopup','dialog');
        summary(cards);
        if(requested&&!document.hidden&&!document.querySelector('dialog[open]'))study(cards);
      }catch{
        if(!guard())return;
        wrap.hidden=false;wrap.replaceChildren();
        const retry=button(wrap,'paper-shelf-retry','Class flashcards unavailable · Retry',()=>load());
        if(book){
          lastRows=null;
          report(true,0);
          if(requested)retry.focus({preventScroll:true});
        }
      }finally{
        requested=false;busy=false;wrap.removeAttribute('aria-busy');
        if(refresh&&active&&!document.hidden&&!dialog)load();
      }
    }
    load();
  }
  return Object.freeze({mount,stop});
})();
;
'use strict';

// One transient workspace per question. Inputs and stack traces stay in the DOM.
window.P3Practice = (() => {
  function put(host,tag,cls='',text) {
    const node=document.createElement(tag);
    node.className=cls;
    if (text!==undefined) node.textContent=text;
    host.append(node);
    return node;
  }
  const wipe=host=>host.replaceChildren();
  const div=(host,cls,text)=>put(host,'div',cls,text);
  function btn(host,label,action,cls='') {
    const b=put(host,'button',cls,label);
    b.type='button';
    b.onclick=action;
    return b;
  }
  function grid(host,rows,cl=''){
   const wrap=div(host,'tablebox');const tbl=put(wrap,'table',cl);
   rows.forEach((row,i)=>{let tr=put(tbl,'tr');row.forEach((s,j)=>{let cell=put(tr,!i||!j?'th':'td','',s);if(!i)cell.scope='col';else if(!j)cell.scope='row'})});
   return tbl;
  }
  function svg(host,view,title){
   const add=(tag,atts={},txt)=>{
    let x=document.createElementNS('http://www.w3.org/2000/svg',tag);for(let [a,b] of Object.entries(atts))x.setAttribute(a,b);
    if(txt!=null)x.textContent=txt;return x;
   };
   let s=add('svg',{viewBox:view,role:'img','aria-label':title,'class':'diagram'});s.append(add('title',{},title));host.append(s);
   const line=(d,color='#648398',width=2)=>s.append(add('path',{d,fill:'none',stroke:color,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round'}));
   const rect=(x,y,w,h,fill='#f3f7fa',stroke='#c5d4df',r=9,sw=1.4)=>s.append(add('rect',{x,y,width:w,height:h,rx:r,fill,stroke,'stroke-width':sw}));
   const text=(x,y,txt,size=16,col='#163449',weight=570)=>s.append(add('text',{x,y,'font-size':size,'font-weight':weight,fill:col,'text-anchor':'middle','dominant-baseline':'middle'},txt));
   return {s,line,rect,text};
  }
  function kmap(host,c,reveal,w,save){
   const type=c.visual;
   const interactive=!!w&&!reveal,twogroup=type==='kmap',full=['row','krow'].includes(type),wrap=type==='wrap',single=type==='minterm';
   const [values,rowLabel,pairLabel]=c.plot[0];
   const labels=['00','01','11','10'];
   const box=div(host,'kmapbox');const m=div(box,'kgrid');
   const corner=div(m,'axis map-corner');
   put(corner,'span','','A');put(corner,'span','','BC');
   for(const x of labels)div(m,'axis',x);
   for(let i=0;i<8;i++){
    const a=i>>2,b=i%4; if(!b)div(m,'axis',String(a));
    if(interactive){
     const toggle=btn(m,w.bits[i],()=>{
      w.touched=true;
      w.bits[i]=w.bits[i]==='0'?'1':'0';toggle.textContent=w.bits[i];toggle.setAttribute('aria-pressed',String(w.bits[i]==='1'));save();
     },'kcell');
     toggle.setAttribute('aria-pressed',String(w.bits[i]==='1'));
     toggle.setAttribute('aria-label','A '+a+', BC '+labels[b]);toggle.dataset.cell=String(i);
    }else{
     div(m,'kcell '+(values[i]==='1'?'set':''),values[i]);
    }
   }
   if(!interactive){
    if(full||twogroup)div(m,'outline horizontal');
    if(twogroup)div(m,'outline vertical');
    if(single)div(m,'outline one');
    if(wrap){div(m,'outline edgeL');div(m,'outline edgeR')}
    if(twogroup){let key=div(box,'mapkey');put(key,'span','tea',rowLabel);put(key,'span','violet',pairLabel)}
   }else div(box,'hint','Tap a cell to switch between 0 and 1.');
  }
  function stackDiagram(host,items,cl=''){
   const holder=div(host,'stackroom '+cl);const inside=div(holder,'stack');
   if(!items.length){div(inside,'emptySlot','Empty');return}
   [...items].reverse().forEach((v,i)=>{
    let s=div(inside,'stackval'+(!i?' topval':''));put(s,'b','',v);if(i===0)put(s,'small','','TOP');
   });
  }
  function stackCard(host,c){
   const type=c.visual;
   let pair=div(host,'stackcard');
   stackDiagram(pair,c.plot[0]);
   const rb=div(pair,'tokbox');
   div(rb,'hint',type==='ops'?'Infix expression':'Next token');
   div(rb,'tokenExample',c.plot[1][0]);
  }
  function adder(host){
   const {line,rect,text}=svg(host,'0 0 555 220','Two half adders connected to an OR gate');
   const teal='#08776a';rect(55,33,112,78,'#e5f7f0','#8cc8b9');rect(259,33,112,78,'#e5f7f0','#8cc8b9');
   text(111,62,'Half adder',16);text(111,85,'1',16,teal);text(315,62,'Half adder',16);text(315,85,'2',16,teal);
   text(22,54,'A');text(22,91,'B');line('M35 54 H55 M35 91 H55 M167 54 H259 M167 91 H202 V188 H415 M371 54 H483 M371 91 H392 V151 H415');
   text(207,41,'P',16,teal);text(228,91,'Cin',16);line('M244 91 H259');text(509,54,'Sum');rect(415,132,58,73,'#f1edff','#ada4df');text(444,169,'OR');line('M473 169 H492');text(521,169,'Carry');text(228,173,'C1',15,teal);text(371,136,'C2',15,teal);
  }
  function railroad(host){
   const {line,rect,text}=svg(host,'0 0 540 195','At least one letter followed by optional digits. Letters may repeat, then digits may repeat.');
   line('M14 100 H526 M63 100 V42 H234 V100 M302 100 V42 H470 V100 M277 100 V164 H497 V100');
   rect(95,76,106,48,'#e3f6ef','#7ab5a8');rect(334,76,106,48,'#e8effc','#90aad1');
   text(148,100,'letter',19);text(387,100,'digit',19);
   for(const x of [43,258,521])line('M'+(x-7)+' 95 l7 5 -7 5');
   for(const x of [147,386])line('M'+(x+7)+' 37 l-7 5 7 5');
   line('M380 159 l7 5 -7 5');
  }
  function gantt(host,plans){
   for(const [label,...parts] of plans){
    const segments=[];
    for(let i=0;i<parts.length;i+=2)segments.push([parts[i],parts[i+1]]);
    const total=segments.reduce((s,x)=>s+x[1],0);
    const {text,rect}=svg(host,'0 0 585 78',label+' CPU schedule');
    text(34,28,label,16);let pos=0;
    const fill={A:'#c9ebe1',B:'#ccdff8',C:'#f8deb2'};
    for(let [task,n] of segments){
     let x=70+pos*494/total,width=n*494/total;
     rect(x,8,width-2,39,fill[task],fill[task],5);text(x+width/2,29,task,16);
     text(x,63,String(pos),14);pos+=n;
    }text(564,63,String(pos),14);
   }
  }
  // Print the supplied minterms as a sum of products. Read only the
  // question, never the grid used to check the student's answer.
  function expression(host,source){
   if(!/^ABC\s*∈\s*\{\s*[01]{3}(?:,\s*[01]{3})*\s*\}$/.test(source))return false;
   const formula=div(host,'map-expression','F = ');
   formula.setAttribute('role','img');
   formula.setAttribute('aria-label','F is 1 for '+source);
   source.match(/[01]{3}/g).forEach((bits,i)=>{
    const term=put(formula,'span','map-term',i?' + ':'');
    for(let j=0;j<3;j++){
     if(j)term.append('.');
     put(term,'span',bits[j]==='0'?'map-not':'','ABC'[j]);
    }
   });
   return true;
  }
  function picture(host,c,answer=false){
   const v=c.visual;
   if(!answer&&c.code&&!(v==='kmap'&&expression(host,c.code)))put(host,'pre','example',c.code);
   if(!answer&&v==='rpn')put(host,'pre','rpn-expression',c.plot[0].join('  '));
   if(!answer&&c.table){
    if(v==='bits')window.ExamLayout.fields(host,c.table.slice(1));
    else grid(host,c.table,v);
   }
   if(!answer&&v==='adder')adder(host);
   if(!answer&&v==='rail')railroad(host);
   if(!answer&&v==='hash')grid(host,[['Slot',0,1,2,3,4,5,6,7,8,9],['Key',...Array(10).fill('·')]],'tight');
   if(!answer&&v==='network')div(host,'path',c.plot[0][0]);
   if(answer&&['fcfs','srt','rr'].includes(v))gantt(host,c.plot);
   if(answer&&v==='pages'){
    const rows=[['Page','FIFO','F / H','LRU','F / H']];
    let mem=[[],[]],order=[[],[]];
    for(let n of c.plot[0]){
     let r=[n];
     for(let j of [0,1]){
      const m=mem[j],o=order[j],hit=m.includes(n);
      if(!hit){if(m.length===3)m[m.indexOf(o.shift())]=n;else m.push(n);o.push(n)}
      else if(j===1){o.splice(o.indexOf(n),1);o.push(n)}
      r.push(m.concat(Array(3-m.length).fill('–')).join('  '),hit?'H':'F');
     }rows.push(r);
    }
    grid(host,rows);
   }
   if(answer&&v==='pipeline'){
    const [[count,cycles],steps]=c.plot;
    const rows=[['I',...Array.from({length:cycles},(_,j)=>j+1)]];
    for(let i=0;i<count;i++){
     rows.push(['I'+(i+1),...Array.from({length:cycles},(_,j)=>steps[j-i]||'')]);
    }
    grid(host,rows,'tight');
   }
   if(answer&&['qkd','paging','segment'].includes(v))div(host,'path',c.plot[0][0]);
   if(answer&&v==='hash')grid(host,[['Slot',0,1,2,3,4,5,6,7,8,9],c.plot[0]],'tight');
  }
  function trace(tokens){
   let s=[],rows=[];
   for(let t of tokens){
    const before=s.slice();let op='';
    if(['*','-','+','/'].includes(t)){
     let b=s.pop(),a=s.pop();
     let n=t==='*'?a*b:t==='-'?a-b:t==='+'?a+b:a/b;
     op=a+' '+t+' '+b+' = '+n;s.push(n);
    }else s.push(Number(t));
    rows.push({before,op,after:s.slice(),token:t});
   }
   return rows;
  }
  // 9618/32/M/J/24 Q5(b). Each column is the stack after one token,
  // filled from the bottom. Future columns contain no solution values.
  function stackHistory(host,rows,done){
   const pane=div(host,'rpn-history');
   const height=Math.max(5,...rows.map(r=>r.after.length));
   pane.setAttribute('role','group');
   pane.setAttribute('aria-label','Stack after each token');
   rows.forEach(({token,after},i)=>{
    const column=div(pane,'rpn-column'+(i===done?' current':''));
    column.setAttribute('role','img');
    column.setAttribute('aria-label','Token '+(i+1)+', '+token+(i<done?', bottom to top '+after.join(', '):', blank'));
    put(column,'b','',token);
    for(let j=height-1;j>=0;j--)put(column,'span','',i<done?after[j]??'':'');
   });
  }
  function tracePlay(host,w,rpnTokens,complete,observe){
   const traceRows=trace(rpnTokens);
   const frame=div(host,'traceboard');
   function paint(){
    wipe(frame);const i=w.step||0,ended=i===traceRows.length,row=traceRows[i],items=ended?traceRows[i-1].after:row.before;
    const nav=div(frame,'flex apart');div(nav,'eyebrow',ended?'COMPLETE':'TOKEN '+(i+1)+' / '+rpnTokens.length);
    btn(nav,'Restart',()=>{if(w.step)w.missed=true;w.step=0;w.rpn='';w.hint='';paint()},'link');
    stackHistory(frame,traceRows,i);
    const stage=div(frame,'tracearea');stackDiagram(stage,items);
    let info=div(stage,'traceinfo');
    if(ended){
     div(info,'hint','Final stack');put(info,'h2','','Result = '+items[0]);
     div(info,'en small',traceRows[i-1].op);btn(info,'Finish trace',()=>complete(w.assist?'shown':w.missed?'corrected':'first'),'primary');
     btn(info,'Back one step',()=>{w.missed=true;w.step=i-1;w.rpn='';w.hint='';paint()},'link');return;
    }
    div(info,'hint',row.op?'Operator':'Operand');
    put(info,'b','opbig',row.token);
    let input,msg;
    const advance=(show=false)=>{
     if(row.op&&!show&&!input.value.trim()){msg.textContent='Enter a value to push.';return}
     if(row.op&&!show&&(!/^[-+]?(?:[0-9]+[.]?[0-9]*|[.][0-9]+)$/.test(input.value.trim())||Number(input.value)!==row.after.at(-1))){
      w.missed=true;observe('miss');msg.textContent='Pop the right operand '+items.at(-1)+' first, then the left operand '+items.at(-2)+'.';msg.className='coral';return;
     }
     if(row.op&&show){w.assist=true;observe('shown')}
     w.step=i+1;w.hint=row.op||'Push '+row.token;w.rpn='';paint();
    };
    if(row.op){
     input=put(info,'input');input.type='text';input.inputMode='decimal';input.value=w.rpn||'';input.placeholder='Value';input.setAttribute('aria-label','Value to push');
     input.oninput=()=>{w.rpn=input.value;};input.onkeydown=e=>{if(e.key==='Enter')advance()};
    }
    let controls=div(info,'flex wrap');btn(controls,row.op?'Check & push':'Push  →',()=>advance(),'primary');
    if(row.op)btn(controls,'Show step',()=>advance(true),'link');
    msg=div(info,'hint',w.hint?'Last step   '+w.hint:'');msg.setAttribute('role','status');
    if(i>0)btn(info,'← Back one step',()=>{w.missed=true;w.step=i-1;w.rpn='';w.hint='';paint()},'link quiet');
   }
   paint();
  }
  function normalized(s,k){
   s=s.trim().replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/').replaceAll('·','.').replace(/\s+/g,'').toLowerCase();
   if(['srt','rr','qkd'].includes(k))s=s.replace(/[→,，;、>\-]/g,'');
   if(k==='kmap'||k==='krow')s=s.replace(/^f=/,'').replaceAll('*','.').replace(/\(([bc]\.?[bc])\)/g,'$1');
   return s;
  }
  function solution(host,c){
   picture(host,c,true);
   if(['kmap','krow'].includes(c.visual))kmap(host,c,true);
   if(c.visual==='truth'){
    const t=[['A','B','Cin','Sum','Carry']];
    for(let i=0;i<8;i++){
     const bits=i.toString(2).padStart(3,'0').split('').map(Number),n=bits.reduce((a,b)=>a+b,0);
     t.push([...bits,n%2,n>>1]);
    }grid(host,t);
   }
   if(c.visual==='rpn'){
    const rows=trace(c.plot[0]);
    stackHistory(host,rows,rows.length);
    grid(host,[['Token','Action'],...rows.map(x=>[x.token,x.op||'Push '+x.token])]);
   }
   if(c.inputs.length) {
    const answers=div(host,'solvalues');
    if(c.visual==='bits'&&c.inputs[0][0]==='Mantissa')
      window.ExamLayout.fields(answers,[c.inputs.map(row=>row[1].split('|')[0])]);
    else for(let [name,correct] of c.inputs)div(answers,'',name+'   '+correct.split('|')[0]);
   }
   const model=put(host,c.visual==='writecode'?'pre':'p','en small',c.a);
   if(c.visual!=='writecode')window.ExamLayout?.decorate(model);
  }
  function truth(host,w,save){
   const rows=[['A','B','Cin','Sum','Carry']];
   for(let i=0;i<8;i++)rows.push([...i.toString(2).padStart(3,'0').split(''),'','']);
   const table=grid(host,rows,'truth');
   for(let i=0;i<16;i++){
    const cell=table.rows[(i>>1)+1].cells[3+i%2];
    const b=btn(cell,w.bits[i],()=>{w.touched=true;w.bits[i]=w.bits[i]==='0'?'1':'0';b.textContent=w.bits[i];b.setAttribute('aria-pressed',String(w.bits[i]==='1'));save()},'bitButton');
    b.setAttribute('aria-label',rows[(i>>1)+1].slice(0,3).join('')+' '+rows[0][3+i%2]);b.setAttribute('aria-pressed',String(w.bits[i]==='1'));
   }
  }

  function flashArt(host,c) {
    if (['row','minterm','wrap'].includes(c.visual)) kmap(host,c,false);
    else if (['minus','ops','pop'].includes(c.visual)) stackCard(host,c);
  }
  function exercise(body,c,complete,store,previous) {
    put(body,'h2','',c.title);
    const prompt=put(body,'p','prompt',c.q);
    window.ExamLayout?.written(prompt);
    const v=c.visual;
    const w={values:c.inputs.map(()=>''),bits:Array(v==='truth'?16:8).fill('0'),step:0};
    let missed=previous,seen=false,logged='',retried=false;
    function observe(result){
      if(result==='shown')seen=true;
      if(seen)result='shown';
      if(logged!==result&&store(result,independent(result)))logged=result;
    }
    const independent=result=>!retried&&!seen&&(result==='first'||result==='corrected');
   const markList=[];
   let msg,sol;
   function save(){
    if(msg){msg.textContent='';markList.forEach(x=>x.classList.remove('right','wrong'))}
    if(sol)sol.hidden=true;

   }
   picture(body,c,false);
   if(v==='kmap'||v==='krow')kmap(body,c,false,w,save);
   if(v==='rpn')tracePlay(body,w,c.plot[0],answer=>reveal(answer),observe);
   if(v==='truth'){div(body,'hint','Tap a value to change it.');truth(body,w,save)}
   if(c.inputs.length){
    let form=div(body,'fields');
    c.inputs.forEach(([label,expected],j)=>{
     const l=put(form,'label','',label);
     const inp=put(l,'input');inp.value=w.values[j];inp.setAttribute('aria-label',label);
     inp.spellcheck=false;inp.maxLength=220;inp.placeholder='…';
     if(v==='bits'&&['Mantissa','Exponent'].includes(label))window.ExamLayout.input(inp,expected.length);
     inp.oninput=()=>{w.values[j]=inp.value;save()};
     inp.onkeydown=ev=>{if(ev.key==='Enter')check()};
     markList.push(inp);
    });
   }else if(!['truth','rpn'].includes(v)){
    const ans=put(body,'textarea',v==='writecode'?'code':'');
    ans.setAttribute('aria-label','Your answer');ans.rows=v==='writecode'?6:3;ans.maxLength=5000;ans.placeholder=v==='writecode'?'Your pseudocode or working':'Your answer';ans.oninput=save;
   }
   msg=div(body,'hint statusline');msg.setAttribute('aria-live','polite');
   const commands=div(body,'flex wrap controls');
   sol=div(body,'solution');sol.hidden=true;
    const auto=!!c.inputs.length||v==='truth'||v==='rpn';
    function reveal(result) {
      if(result==='corrected')retried=true;
      if (result==='first'&&missed) result='corrected';
      observe(result);
      if (seen && result!=='self') result='shown';
      wipe(sol);
      sol.hidden=false;
      const titles={first:'Correct on the first try',corrected:'Correct after a retry',shown:'Worked solution',self:'Compare your answer'};
      div(sol,'eyebrow',titles[result]);
      solution(sol,c);
      const acts=div(sol,'flex wrap solacts');
      if (result!=='shown') btn(acts,'Review again',()=>complete('again'));
      btn(acts,result==='shown'?'Save for review':result==='self'?'I checked my work':'Continue',()=>complete(result,independent(result)),'primary');
      sol.scrollIntoView({block:'nearest'});
    }
   function check(){
    if(w.values.some(x=>!x.trim())){
     msg.textContent='Complete each field before checking.';msg.className='statusline coral';return;
    }
    if(['truth','krow','kmap'].includes(v)&&w.bits.every(x=>x==='0')&&!w.touched){
     msg.textContent='Fill in the grid cells before checking.';msg.className='statusline coral';return;
    }
    let errors=0;
    c.inputs.forEach(([name,allowed],i)=>{
     let valid=allowed.split('|').map(a=>normalized(a,v)).includes(normalized(w.values[i],v));
     markList[i].classList.toggle('right',valid);markList[i].classList.toggle('wrong',!valid);
     if(!valid)errors++;
    });
    let mapErrors=0;
    if(['truth','krow','kmap'].includes(v)){
     const goal=c.plot[0][0];
     w.bits.forEach((n,i)=>{if(n!==goal[i])mapErrors++});
    }
    const ok=!mapErrors&&!errors;
    msg.className='statusline '+(ok?'tea':'coral');
    msg.textContent=ok?'Correct.':[
      mapErrors ? 'Check '+mapErrors+' grid cell'+(mapErrors===1?'':'s')+'.' : '',
      errors ? 'Recheck '+errors+' field'+(errors===1?'':'s')+'.' : '',
      v==='kmap' ? 'Columns run 00, 01, 11, 10.' : ''
    ].filter(Boolean).join(' ');
    if(ok) reveal('first');
    else { missed=true;retried=true;observe('miss');sol.hidden=true; }
   }
   if(c.inputs.length||v==='truth')btn(commands,'Check answer',check,'primary');
   btn(commands,auto?'Show solution':'Compare with model answer',()=>{
     if(!sol.hidden){sol.hidden=true;return}
     const written=body.querySelector('textarea')?.value.trim();
     reveal(!auto && written?'self':'shown');
   },auto?'link':'primary');
  }
  return {put,div,btn,flashArt,exercise,solution,picture};
})();
;
'use strict';

// Explicit matches for the 28 machine-checked tasks in round1. A shared
// unit or source number alone is not evidence of practising the same skill.
window.P3Pairs=(()=>{
  const map=Object.freeze({
    'd13-63_1':['13-68','13-67','13-66'],
    'd13-83_1':['13-78','13-80','13-85'],
    'd13-83_2':['13-81','13-84','13-80'],
    'd13-97_1':['13-94','13-95'],
    'd14-21_1':['14-24'],
    'd14-33_1':['14-30','14-31'],
    'd15-15_1':['15-14','15-11','15-12'],
    'd15-50_1':['15-48','15-73'],
    'd15-58_1':['15-57'],
    'd15-70_1':['15-79','15-68','15-66'],
    'd15-74_1':['15-47','15-72','15-73'],
    'd15-77_1':['15-59','15-55','15-76'],
    'd15-78_1':['15-79','15-66','15-65','15-68','15-67'],
    'd16-09_1':['16-06_2','16-07'],
    'd16-17_1':['16-14','16-15','16-16'],
    'd16-22_1':['16-20'],
    'd16-22_2':['16-19','16-21'],
    'd16-30_1':['16-27_2','16-27'],
    'd16-35_1':['16-32','16-32_2','16-33'],
    'd16-40_1':['16-38','16-41'],
    'd16-49_1':['16-47','16-46'],
    'd16-53_1':['16-50','16-51','16-52'],
    'd16-68_1':['16-66','16-67'],
    'd16-72_1':['16-70','16-69','16-82'],
    'd16-72_2':['16-71','16-73','16-74'],
    'd16-76_1':['16-73','16-74','16-75','16-69'],
    'd17-12_1':['17-10','17-11'],
    'd17-49_1':['17-47']
  });
  const tasks=Object.freeze(Object.keys(map));
  const links=new Map(tasks.map(k=>[k,map[k].map(s=>'f'+s+(s.includes('_')?'':'_1'))]));
  const matches=(task,card)=>links.get(task)?.includes(card)===true;
  const valid=r=>!!r&&tasks.includes(r.task)&&['known','again'].includes(r.rating)&&
    ['first','fixed','miss','help'].includes(r.outcome);

  // Only the first attempt in this account qualifies. Keep the event in
  // this round, separate from the mutable review schedule, until settled.
  function track(task,done,previous){
    if(previous||!tasks.includes(task))return null;
    const pair=done.filter(x=>matches(task,x.item.key));
    if(!pair.length||!pair.every(x=>x.last==='known'||x.last==='again'))return null;
    const rating=pair.every(x=>x.last==='known')?'known':'again';
    let first,help=false,fixed=false,blocked=false;
    function see(mark,saved=true){
      if(!saved){blocked=true;return}
      if(!first&&['first','miss','shown'].includes(mark))first=mark;
      if(mark==='shown')help=true;
      if(first==='miss'&&mark==='corrected'&&!help)fixed=true;
    }
    function result(){
      if(!first||blocked)return null;
      const outcome=first==='shown'?'help':first==='first'?'first':fixed?'fixed':'miss';
      return {task,rating,outcome};
    }
    return {see,result};
  }
  return Object.freeze({matches,tasks,valid,track});
})();
;
'use strict';

// The original PR deck and these derived questions have independent schedules.
window.P3Round = (() => {
  const {put,div,btn,flashArt,exercise}=window.P3Practice;
  const intervals=[1,1,3,7,14];
  const labels={known:'Recalled · self-rated',again:'Review again',first:'Correct first try',
    corrected:'Correct after help or retry',shown:'Solution viewed',self:'Self-checked',miss:'Needs another try'};
  const flash=c=>c.key.startsWith('f');
  const category={13:'Data representation',14:'Communication',15:'Hardware & logic',16:'System software',17:'Security'};
  const sets=[
    ['K-map','d15-78_1',['15-79','15-68','15-65','15-66']],
    ['RPN','d16-76_1',['16-73','16-74','16-75','16-69']],
    ['Scheduling','d16-17_1',['16-14','16-15','16-16','16-10']],
    ['Pseudocode','d13-34_1',['13-34','13-33','13-32','13-31']]
  ];
  function clean(raw) {
    const rows={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return rows;
    for(const key of window.P3Pack.ids){
      if(!Object.hasOwn(raw,key))continue;
      const r=raw[key],valid=key[0]==='f'?['known','again']:['miss','first','shown','corrected','self','again'];
      if(!r||!Number.isInteger(r.day)||r.day<0||r.day>=2999986||
        !Number.isInteger(r.stage)||r.stage<0||r.stage>=intervals.length||
        !valid.includes(r.initial)||!valid.includes(r.last)||
        r.due!==r.day+intervals[r.stage]||
        (r.stage===0)!==['again','miss','shown'].includes(r.last))continue;
      rows[key]={day:r.day,due:r.due,stage:r.stage,initial:r.initial,last:r.last};
      if(key[0]==='d'&&r.assisted===true)rows[key].assisted=true;
      if(key[0]==='d'&&r.solved===true&&['first','corrected'].includes(r.last))rows[key].solved=true;
    }
    return rows;
  }
  function record(state,save,key,day,last,independent=false){
    const before=state.paperRound,rows=clean(before),prev=rows[key];
    if(prev&&day<prev.day)return false;
    if(last==='first'&&prev&&prev.initial!=='first')last='corrected';
    const failed=['again','miss','shown'].includes(last);
    const stage=failed?0:Math.min(4,Math.max(1,(prev?.stage||0)+(prev?.due<=day?1:0)));
    const early=!failed&&prev?.stage>0&&day<prev.due;
    const at=early?prev.day:day;
    rows[key]={day:at,due:at+intervals[stage],stage,initial:prev?.initial||last,last};
    if(prev?.assisted||last==='shown')rows[key].assisted=true;
    if(key[0]==='d'&&independent&&['first','corrected'].includes(last))rows[key].solved=true;
    if(!Object.hasOwn(clean(rows),key))return false;
    state.paperRound=rows;
    try{
      // Refuse a new rating before it can block the existing profile queue.
      const copy=window.ClassCloud?.g12&&window.CleanProfile?.copy(state);
      if((!copy||new TextEncoder().encode(JSON.stringify(copy)).length<=300000)&&save())return true;
    }catch{}
    if(before===undefined)delete state.paperRound;
    else state.paperRound=before;
    return false;
  }

  function plan(items,rows,today,target='',chapter='',retry=false){
    const rank=c=>{
      const r=rows[c.key];
      return !r?1:r.due<=today?0:2;
    };
    // An exercise key is a single fixed question, not a bank of variants.
    // Do not repeat that exact solution to manufacture evidence of transfer.
    const queue=items.filter(c=>{
      const r=rows[c.key];
      if(chapter&&!c.src.startsWith(chapter))return false;
      if(retry)return r?.stage===0;
      if(target||!r)return true;
      if(r.due>today)return false;
      return flash(c)||!(r.solved||r.last==='first');
    });
    const due=(a,b)=>rank(a)-rank(b)||(rows[a.key]?.due||0)-(rows[b.key]?.due||0);
    queue.sort(due);
    let cards=queue.filter(flash);
    const tasks=queue.filter(c=>!flash(c));
    const chosen=tasks.find(c=>c.key===target);
    if(target&&!chosen)return [];
    if(!chosen&&!retry){
      // Pick a unit from the next card, so units without an exercise still surface.
      const unit=cards[0]?.unit;
      const same=tasks.find(c=>c.unit===unit&&rank(c)<=1);
      const task=tasks.length&&rank(tasks[0])===0?tasks[0]:same||tasks.find(c=>rank(c)<=1);
      if(task&&(!unit||task.unit===unit||rank(task)<rank(cards[0]))){
        const pool=cards.filter(c=>c.unit===task.unit);
        const related=c=>window.P3Pairs?.matches(task.key,c.key);
        pool.sort((a,b)=>Number(!!related(b))-Number(!!related(a))||rank(a)-rank(b)||due(a,b));
        // Reserve a slot for new/due material even with four reviewed matches.
        const next=cards.find(c=>c.unit===task.unit);
        if(next&&pool.indexOf(next)>=4&&rank(next)<rank(pool[3]))pool.splice(3,0,next);
        return [...pool.slice(0,4),task];
      }
      if(unit){
        const review=tasks.find(c=>c.unit===unit);
        return [...cards.filter(c=>c.unit===unit).slice(0,4),...(review?[review]:[])];
      }
    }
    const task=chosen||tasks[0];
    if(chosen){
      const focus=sets.find(s=>s[1]===target)?.[2]||[];
      const priority=c=>{
        const n=focus.indexOf(c.src);
        return n>=0?n:window.P3Pairs?.matches(task.key,c.key)?4:
          c.link===task.src||c.src===task.src?5:c.unit===task.unit?6:7;
      };
      cards=cards.filter(c=>c.unit===task.unit).sort((a,b)=>priority(a)-priority(b)||due(a,b));
    }
    return [...cards.slice(0,4),...(task?[task]:[])];
  }
  let dispose;
  function stop(){dispose?.();dispose=null}
  function mount(host,{state,save,today,report,preview}){
    stop();
    const cloud=window.ClassCloud,owner=cloud?.code;
    if(!preview&&(!cloud?.g12||!owner||!cloud.paperRound||
       (report&&!Object.values(clean(state.paperRound)).some(r=>r.stage===0)))){
      report?.(false,0);return;
    }
    const tile=div(host,'p3-round p3-tile');
    tile.hidden=true;
    let active=true,dialog=null,items=[],loadId=0;
    const live=()=>active&&tile.isConnected&&(preview||
      (cloud===window.ClassCloud&&owner===cloud.code&&cloud.g12&&!tile.closest('[inert],#app[hidden]')));
    let settle=null;
    function leavePage(e){if(!e.persisted)settle?.()}
    function close(){
      settle?.();settle=null;
      dialog?.close();dialog?.remove();dialog=null;
    }
    dispose=()=>{
      close();active=false;tile.remove();
      window.removeEventListener('pagehide',leavePage);
      document.removeEventListener('visibilitychange',resume);
    };
    const rows=()=>clean(state.paperRound);
    const pending=()=>{
      const r=rows();
      return items.filter(c=>r[c.key]?.stage===0);
    };
    const caption=list=>{
      const count=list.filter(flash).length,n=list.length-count;
      return [count?count+' short card'+(count===1?'':'s'):'',n?n+' problem'+(n===1?'':'s'):''].filter(Boolean).join(' + ');
    };
    function render(){
      tile.replaceChildren();
      const retry=pending().length;
      tile.hidden=!items.length||!!(report&&!retry);
      report?.(!tile.hidden,retry);
      if(tile.hidden)return;
      const line=div(tile,'flex apart wrap');
      const left=div(line,'');
      div(left,'eyebrow',report?'PAPER 3  /  REVIEW':'PAPER 3  /  QUICK ROUND');
      const next=plan(items,rows(),today(),'', '',!!report);
      put(left,'h2','',report?retry+' to revisit':caption(next)||'Caught up for now');
      div(left,'hint','Based on flashcards by Zhao Jiachen');
      btn(line,report?'Review now':'Choose round',()=>load(true),'primary');
      if(preview)dashboard(tile);
    }
    function sheet(){
      close();
      dialog=put(document.body,'dialog','p3-round p3-sheet');
      dialog.setAttribute('aria-label','Paper 3 quick round');
      dialog.oncancel=e=>{e.preventDefault();close();render()};
      dialog.showModal();
      return dialog;
    }
    function dashboard(parent){
      const pane=div(parent,'p3-menu');
      if(!preview){
        const hdr=div(pane,'flex apart');
        div(hdr,'eyebrow','PAPER 3  /  CHOOSE A ROUND');
        btn(hdr,'Close',()=>{close();render()},'link');
      }
      const stats=div(pane,'p3-stats'),r=rows();
      const tried=items.filter(c=>r[c.key]),ex=tried.filter(c=>!flash(c));
      const stat=(value,title)=>{const box=div(stats,'');put(box,'strong','',value);div(box,'hint',title)};
      stat(tried.filter(flash).length+' / '+items.filter(flash).length,'Cards rated');
      stat(ex.length+' / '+items.filter(c=>!flash(c)).length,'Problems tried');
      const marked=ex.filter(c=>c.inputs.length||['truth','rpn'].includes(c.visual));
      stat(marked.length?marked.filter(c=>r[c.key].initial==='first').length+' / '+marked.length:'—','First try correct');
      stat(pending().length,'To revisit');
      if(!preview)div(pane,'hint subhead','After linked cards, your first check goes to your teacher automatically. Your account, problem ID, card rating, result and time are recorded. Typed answers stay private. Grades are unaffected.');
      const choices=div(pane,'flex wrap');
      const choose=(id='',chapter='',retry=false,onlyTask=false)=>{
        let list=plan(items,rows(),today(),id,chapter,retry);
        if(onlyTask)list=list.filter(c=>!flash(c));
        if(list.length)run(list);
        else notice.textContent='No new or due questions here. Choose a specific problem below to practise again.';
      };
      const notice=div(pane,'hint');
      notice.setAttribute('role','status');
      if(plan(items,r,today()).length)btn(choices,'Next round  →',()=>choose(),'primary');
      else notice.textContent='Caught up for now. You can still choose a specific problem.';
      if(pending().length)btn(choices,'Review mistakes',()=>choose('','',true));
      div(pane,'eyebrow subhead','FOCUSED ROUNDS');
      const tools=div(pane,'p3-focus');
      for(const [name,key] of sets){
        const pick=plan(items,r,today(),key);
        if(!pick.length)continue;
        const b=btn(tools,name,()=>choose(key));
        const icon=div(b,'p3-symbol');
        const type=items.find(c=>c.key===key).visual;
        icon.dataset.art=type;icon.setAttribute('aria-hidden','true');
        if(type==='writecode')icon.textContent='</>';
        else for(let i=0;i<(type==='kmap'?8:3);i++)put(icon,'i');
        put(b,'small','',caption(pick));
      }
      if(!tools.children.length)tools.previousElementSibling.remove();
      const picker=div(pane,'flex wrap selectrow');
      const select=put(picker,'select');
      select.setAttribute('aria-label','Chapter');
      for(const [num,name] of Object.entries(category)){
        if(items.some(c=>c.src.startsWith(num)))put(select,'option','',num+' · '+name).value=num;
      }
      btn(picker,'Study chapter',()=>choose('',select.value));
      const tasks=items.filter(c=>!flash(c));
      if(tasks.length){
        const row=div(pane,'flex wrap selectrow');
        const sel=put(row,'select');
        sel.setAttribute('aria-label','Practice problem');
        for(const c of tasks)put(sel,'option','',c.unit+' · '+c.title).value=c.key;
        btn(row,'With cards',()=>choose(sel.value));
        btn(row,'Practice only',()=>choose(sel.value,'',false,true));
      }
      div(pane,'hint subhead','First try includes auto-checked problems only. Cards and open responses use your own rating.');
    }
    function run(list){
      const page=sheet(),done=[];
      let tracker=null,reportRow=null,status=null;
      const messages={
        recorded:'Recorded in the class report.',
        existing:'Your original check is already in the class report.',
        pending:'Sync pending. This tab will retry automatically.',
        failed:'Class report unavailable. Your practice is still saved.'
      };
      function updateStatus(state){
        if(status)status.textContent=messages[state];
      }
      // A miss can still become a correction. Settle it on exit, when
      // the solution is shown, or as soon as the student gets it right.
      function recordCheck(){
        if(reportRow||!tracker||preview||!live()||page!==dialog)return;
        reportRow=tracker.result();
        if(!reportRow)return;
        status.textContent='Syncing class report…';
        if(!cloud.recordP3Check?.(reportRow,updateStatus))updateStatus('failed');
      }
      settle=recordCheck;
      function showReport(body){
        if(!reportRow)return;
        const section=div(body,'p3-report');
        const rating=reportRow.rating==='known'?'Got it on all linked cards':'Again on at least one linked card';
        const result={first:'correct first try',miss:'missed first try',fixed:'missed, then corrected',help:'help before checking'}[reportRow.outcome];
        div(section,'eyebrow','CLASS REPORT');
        div(section,'',rating+' · '+result);
        section.append(status);
      }
      function paint(){
        if(!live()||dialog!==page)return;
        page.replaceChildren();
        const bar=div(page,'flex apart p3-top');
        const c=list[done.length];
        div(bar,'eyebrow',c?'PAPER 3   /   '+c.unit+'   ·   '+(done.length+1)+' OF '+list.length:'PAPER 3  /  RESULTS');
        btn(bar,'Close',()=>{close();render()},'link');
        const steps=div(page,'p3-steps');
        list.forEach((x,i)=>div(steps,i<done.length?'passed':i===done.length?'current':''));
        page.scrollTop=0;
        const body=div(page,'p3-body');
        body.tabIndex=-1;body.focus({preventScroll:true});
        if(!c){
          put(body,'h2','','Round complete');
          const misses=done.filter(x=>x.stage===0);
          for(const x of done){
            const row=div(body,'p3-result');
            div(row,'',x.item.title||x.item.q);
            div(row,(x.stage?'tea':'coral'),labels[x.last]);
          }
          const days=Math.min(...done.filter(x=>!x.solved&&x.last!=='first').map(x=>x.due-today()));
          div(body,'hint subhead',misses.length?'Items marked for review are ready to practise again.':
            !Number.isFinite(days)?'Solved independently. You can still choose this problem in Practice only.':
            days===1?'Your next scheduled review is tomorrow.':'Your next scheduled review is in '+days+' days.');
          showReport(body);
          const controls=div(body,'flex wrap subhead');
          if(misses.length)btn(controls,'Retry '+misses.length,()=>load(true,'retry'),'primary');
          btn(controls,'Finish',()=>{close();render()},misses.length?'':'primary');
          return;
        }
        const warn=div(body,'coral');warn.setAttribute('role','status');
        function store(result,independent=false){
          if(!live()||page!==dialog||!body.isConnected)return false;
          const saved=record(state,save,c.key,today(),result,independent);
          if(!flash(c)&&tracker){
            tracker.see(result,saved);
            if(saved&&result==='miss'&&!reportRow)status.textContent='Try again before viewing the solution to record a correction. Closing now records the miss.';
            if(saved&&['first','corrected','shown'].includes(result))recordCheck();
          }
          if(saved){warn.textContent='';return true}
          warn.textContent='Progress was not saved. Check your connection and retry.';
          return false;
        }
        function complete(result,independent=false){
          if(!store(result,independent))return;
          done.push({item:c,...state.paperRound[c.key]});paint();
        }
        if(flash(c)){
          const study=div(body,'study');
          div(study,'eyebrow','QUICK RECALL');
          put(study,'h1','',c.q);
          const art=div(study,'art');
          flashArt(art,c);
          if(!art.childElementCount)art.hidden=true;
          const act=div(body,'answerbar flex wrap');
          btn(act,'Show answer',()=>{
            act.replaceChildren();
            const reveal=div(study,'reveal');
            div(reveal,'eyebrow','ANSWER');
            div(reveal,'en'+(c.visual==='code'?' code':''),c.a);
            btn(act,'Again',()=>complete('again'));
            btn(act,'Got it',()=>complete('known'),'primary').focus({preventScroll:true});
            act.scrollIntoView({block:'nearest'});
          },'primary');
        }else{
          div(body,'eyebrow','APPLY IT');
          const previous=!!rows()[c.key];
          if(!preview)tracker=window.P3Pairs?.track(c.key,done,previous);
          if(tracker){
            status=div(body,'hint p3-check-status','Your teacher receives this check automatically, without your typed answer.');
            status.setAttribute('role','status');
          }
          exercise(body,c,complete,store,previous);
        }
      }
      paint();
    }
    async function load(open=false,mode=''){
      const id=++loadId;
      try{
        const result=preview?{items:preview}:await cloud.paperRound();
        if(!live()||id!==loadId)return;
        const changed=dialog&&JSON.stringify(result.items)!==JSON.stringify(items);
        items=result.items;
        if(changed)close();
        render();
        if(open&&!tile.hidden){
          if(report||mode==='retry'){
            const list=plan(items,rows(),today(),'','',true);
            if(list.length)run(list);
          }else dashboard(sheet());
        }
      }catch{
        if(!live()||id!==loadId)return;
        close();tile.replaceChildren();report?.(false,0);
        if(items.length){
          div(tile,'hint','Could not refresh this round.');
          btn(tile,'Try again',()=>load(open,mode));
        }
      }
    }
    function resume(){
      if(!document.hidden&&live())load();
    }
    if(!preview){
      document.addEventListener('visibilitychange',resume);
      window.addEventListener('pagehide',leavePage);
    }
    load();
  }
  return {clean,record,plan,mount,stop};
})();
;
// Keep class acknowledgements separate from private accounts. Link only verified PRs.
(() => {
  'use strict';
  const credits = [
    {alias:window.PaperCardPack.author, handle:'ElizabethZHAO', contribution:'Thank you, Jiachen, for writing 380 Paper 3 flashcard drafts. You gave classmates a way to practise recalling key ideas from Chapters 13–17, one card at a time.', pr:1},
    {alias:window.AnswerEditors?.contributor||'Jenny Jia · Class of 2028', avatar:window.AnswerEditors?.contributorAvatar, contribution:'Thank you, Jenny, for giving classmates a place to keep notes and tools to fill gaps, match items and write pseudocode. Teachers can try the questions before publishing them.', pr:2},
  ];
  if (!credits.length || typeof document === 'undefined') return;
  const footer = document.querySelector('body > footer');
  if (!footer) return;

  function add(parent, tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }

  const button = add(footer, 'button', 'Contributors');
  footer.style.columnGap = '1rem';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = () => {
    const dialog = add(document.body, 'dialog');
    dialog.setAttribute('aria-labelledby', 'contributors-title');
    const head = add(dialog, 'div', '', 'profile-title');
    add(head, 'h2', 'Contributors').id = 'contributors-title';
    const close = add(head, 'button', '', 'close-profiles');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close contributors');
    close.onclick = () => dialog.close();
    for (const {alias, handle, avatar, contribution, pr} of credits) {
      const item = add(dialog, 'section', '', 'worked');
      const title = add(item, 'strong', [alias, handle && '@' + handle].filter(Boolean).join(' · '), avatar && 'sd-contributor');
      if (avatar) title.prepend(avatar(48));
      add(item, 'p', contribution);
      if (!Number.isSafeInteger(pr) || pr < 1) continue;
      const link = add(item, 'a', 'View pull request #' + pr + ' ↗', 'exit');
      link.style.display = 'inline-block';
      link.style.paddingBlock = '12px';
      link.href = 'https://github.com/haoni0818/cs-learning-platform/pull/' + pr;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  };
})();
;
'use strict';
// Browser-local revision. Only homework stores responses, limited to validated fields.
(()=>{
  const app=document.querySelector('#app'),storage=document.querySelector('#storage');
  const reset=document.querySelector('#clear'),confirm=document.querySelector('#confirm');
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const key='cs-guest-ch1-v1:'+new URL('./',location.href).pathname;
  const fresh=()=>({days:[],passed:{},cards:{},cardReviews:{},tries:{},sessions:{},reviews:{},recent:{},logs:{}});
  let profiles=window.LocalProfiles;
  let homeworkOpen=false;
  let state=fresh(),topics,mode='skills',session,slot,persistent=true;
  let dailyReview,reviewList,fromGoalReview=false;
  let earnedNow=null;
  const day=()=>Math.floor((Date.now()+8*3600000)/86400000);
  const recall=window.GuestRecall;
  const mastered=id=>recall.mastered(state,id);
  const add=(parent,tag,cls='',value)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(value!=null)e.textContent=value;
    parent.append(e);return e;
  };
  function button(host,cls,caption,act){
    const b=add(host,'button',cls,caption);b.type='button';b.onclick=act;return b;
  }
  function art(host,file){
    const img=add(host,'img');img.alt='';img.src=window.GuestArt?.[file]||'./'+file+'.svg';return img;
  }
  function count(k,i){
    const cards=k==='cards';
    return topics[i][cards?'cards':'skills'].filter((_,j)=>state[k][(cards?10:4)*i+j]).length;
  }
  function save(){
    if(!persistent)return false;
    return profiles.save(state);
  }
  const marks=()=>window.SavedShelf.controls(state,save,message=>profiles.alert(message));
  const cases=window.CasePractice;
  const labs=window.CSLab;
  const studio=window.QuestionStudio;
  const studioViews=new WeakMap();
  const review=window.TopicReview;
  const coach=window.RepairCoach;
  const networks=window.GuestNetworks;
  const currentTopic=i=>networks.inChapter(state,i);
  const currentSkill=id=>currentTopic(Number.isInteger(id)?Math.floor(id/4):0);
  const currentCard=id=>currentTopic(Math.floor(id/10));
  const savedItems=()=>window.StudyMarks.list(state);
  let savedFilter='all';
  const savedRef=(id,index)=>({kind:Number.isInteger(id)?'practice':'follow',id,index});
  // The board starts with example 1. Start homework practice on another
  // example and rotate locally, without adding any data to the submission.
  const nextExamples=new Map();
  const teacherPicks=new WeakMap();
  const personalPicks=new WeakMap();
  let previewOnly=false;
  const skillPath=()=>location.hash.startsWith('#skill');
  const boardPath=()=>location.hash.startsWith('#topic');
  const reviewCourse=()=> (profiles.cloud?window.ClassCloud.g12:state.chapter===3)?'g12':'g11';
  const sceneProgress=()=>window.StudyScenes.progress(state,day());
  function rememberScenes(before){
    const after=sceneProgress();
    if(after.record)state.scenes=after.record;
    if(!before)return;
    const earned=after.earned.find(id=>!before.earned.includes(id));
    if(earned)earnedNow=earned;
  }
  function chooseScene(id,seen){
    const view=sceneProgress();
    if(!view.earned.includes(id))return false;
    if(!view.record)return id==='meadow';
    const original=state.scenes;
    state.scenes={...view.record,choice:id,
      seen:seen?view.earned.filter(k=>k!=='meadow'):[...new Set([...view.record.seen,id])]};
    if(!save()){state.scenes=original;return false;}
    const banner=app.querySelector('.day-goals');
    if(banner&&banner.dataset.scene!==id){
      banner.dataset.scene=id;
      const old=banner.querySelector(':scope>img');
      old.replaceWith(art(banner,id));
    }
    const link=app.querySelector('.scene-open');
    if(link)window.StudyScenes.label(link,sceneProgress());
    return true;
  }
  const pendingTopic=()=>{
    const p=window.TopicPlan.pending(state,topics,day());
    return p&&currentTopic(p.topic)?p:null;
  };
  const nextTopic=()=>pendingTopic()||window.TopicPlan.closest(state,topics,day());
  function practiseTopic(){
    const plan=nextTopic();
    if(!plan)return home();
    if(plan.resume)return start(plan.key,plan.topic);
    if(state.sessions.focus&&!pendingTopic())return start('skills-'+plan.topic,plan.topic);
    rebuildSession('focus',plan.remaining,plan.name);
  }
  function openScenes(){
    const view=sceneProgress();
    if(view.fresh.length)chooseScene(view.choice,true);
    const plan=view.earned.includes('coast')?pendingTopic():nextTopic();
    if(plan&&!plan.resume&&plan.remaining.length<=2)plan.targets=plan.remaining.map(id=>skillFor(id).name);
    window.StudyScenes.open({view,plan,add,button,art,
      save:id=>chooseScene(id,true),start:practiseTopic});
  }
  function sceneAccess(host){
    const entry=button(host,'scene-open','',openScenes);
    window.StudyScenes.label(entry,sceneProgress());
  }
  function rewardPicture(host,fallback){
    const id=earnedNow;
    earnedNow=null;
    if(!id||!sceneProgress().fresh.includes(id))return art(host,fallback);
    const tile=add(host,'div','scene-award');
    tile.dataset.scene=id;
    art(add(tile,'span','scene-picture'),id);
    add(tile,'strong','',window.StudyScenes.titles[id]);
    const reason=id==='coast'?'Topic complete':id==='grove'?'3-day streak':'7-day streak';
    const note=add(tile,'small','',reason+' · Unlocked');
    note.setAttribute('role','status');
    const apply=button(tile,'small-btn','Use scene',()=>{
      if(!chooseScene(id,false)){
        note.textContent='Could not save scene.';return;
      }
      note.textContent='Selected for Today';
      apply.textContent='In use';
      apply.disabled=true;
    });
  }
  function clear(){
    dailyReview=reviewList=null;
    window.WeeklyGoal?.stop();
    window.PastPapers?.stop();
    window.NetworkExplain.stop();
    window.G12Recall?.stop();
    window.WeeklyStudent?.stop();
    window.G12Homework?.stop();
    window.PaperCardShelf?.stop();
    window.P3Round?.stop();
    refreshPapers=refreshWeeks=homePaper=null;
    document.querySelector('dialog.warmup-panel[open]')?.close();
    window.LabMedia.stop();
    window.OOPPractice?.stop();
    app.replaceChildren();app.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function read(){
    earnedNow=null;
    try{
      const data=JSON.parse(profiles.read());
      if(data&&Array.isArray(data.days)&&['passed','cards','tries','sessions'].every(k=>data[k]&&typeof data[k]==='object'&&!Array.isArray(data[k]))){
        state=data;
        if(!Number.isInteger(state.chapter)||state.chapter<2||!networks.labelFor(state.chapter))delete state.chapter;
        if(!state.recent||typeof state.recent!=='object')state.recent={};
        if(!state.logs||typeof state.logs!=='object')state.logs={};
        state.goalCards=window.GuestCards.calendar(state,day());
        rememberScenes();
        trimRecaps();
      }
      else if(data!==null)throw Error();
    }catch{
      persistent=false;
      profiles.alert('Unable to read this profile. Changes will not overwrite saved work.');
    }
  }
  reset.onclick=()=>confirm.showModal();
  confirm.onclose=()=>{
    if(confirm.returnValue==='reset'){
      earnedNow=null;
      const original=state;
      state=fresh();
      if(original.homework)state.homework=original.homework;
      if(original.ratings)state.ratings=original.ratings;
      const {mine}=window.StudioLog.list(original);
      if(mine.length)state.studio={mine};
      if(original.marks)state.marks=original.marks;
      if(persistent&&!save())state=original;
      home();
    }
  };
  let renderedDay;
  // Do not reconstruct questions from
  // aggregate scores saved by older releases or store any text a guest typed.
  function trimRecaps(){
    const today=day();
    for(const d of Object.keys(state.logs)){
      if(+d<today-6||+d>today)delete state.logs[d];
    }
  }
  function recapRows(d){
    const log=state.logs[d];
    if(!Array.isArray(log)||!log.length||log.length>3||(log.length<3&&log[0]?.total!==log.length))return null;
    const rows=log.map(r=>{
      if(!Number.isInteger(r?.index)||typeof r.correct!=='boolean')return null;
      const skill=skillFor(r.id),item=skill?.items[r.index];
      return item?{...r,skill,item}:null;
    });
    return rows.every(Boolean)?rows:null;
  }
  const cardDays=()=>Object.keys(state.goalCards||{}).map(Number);
  function corrected({id,index}){
    const entries=Number.isInteger(id)?state.skillMisses?.[id]:reviewFor(id)?.misses;
    return !!entries?.find(m=>m.index===index)?.corrected;
  }
  function openDay(d,focus='week',{fromResults=false,onReturn}={}){
    const date=d===day()?'Today':new Date(d*86400000).toLocaleDateString('en-GB',{
      weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
    const id=state.goalCards?.[d];
    const card=concept(id)?{...concept(id),topic:cardTopic(id).name,id}:null;
    const rows=recapRows(d),daily=state.days.includes(d);
    let retried=false;
    const origin=[...app.querySelectorAll('.goal-day')].indexOf(document.activeElement);
    function record({id,index},correct,code){
      // Retry the exact question, leaving the original score, scheduled
      // review, and homework versions alone. Never persist the typed answer.
      const field=Number.isInteger(id)?'skillMisses':'followUps';
      const original=state[field];
      state[field]={...original};
      if(Number.isInteger(id)){
        if(!state.skillMisses[id]?.some(m=>m.index===index))window.GuestRecall.remember(state,id,index,false,1);
        window.GuestRecall.remember(state,id,index,correct,1,code);
      }else if(!window.GuestFollowUp.record(state,id,index,day(),correct,false)){
        state[field]=original;return false;
      }
      if(save()){retried=true;return true;}
      state[field]=original;return false;
    }
    const before=state.marks;
    window.GoalRecap.open({date,rows,card,daily,focus,terms,check,corrected,record,offer:offerChallenge,
      backLabel:fromResults?'Back to results':undefined,
      quickCheck:(host,row)=>quickCheck(host,row.id,row.index),
      marks:marks(),closed:()=>{
        if(fromResults)return onReturn?.();
        if((!retried&&before===state.marks)||!app.querySelector('.tabs'))return;
        const y=window.scrollY;
        home();window.scrollTo(0,y);
        const opener=focus==='week'?app.querySelectorAll('.goal-day')[origin]:
          app.querySelector(focus==='card'?'.goal-row[data-goal=card]':'.goal-row[data-goal=daily]');
        opener?.focus({preventScroll:true});
      }});
  }
  function openWeek(){
    const today=day();
    if(renderedDay!==today)home();
    const upcoming=followRows().concat(reviewRows())
      .filter(row=>currentSkill(row.id)&&row.status!=='kept'&&!mastered(row.id))
      .map(row=>({name:skillFor(row.id).name,due:row.due}))
      .sort((a,b)=>a.due-b.due);
    return window.WeekInsight.open({state,today,topics,upcoming,review:backToMistakes,suggestion:dailyReview?.(),
      daily:state.sessions.daily||skillPlan(today,false).ids.length?
        ()=>today===day()&&!state.days.includes(today)?start('daily'):home():null,
      change:choosePractice,
      card:todayCard(today).done?null:()=>today===day()&&!todayCard(today).done?startGoalCard():home(),
      practice:i=>{if(Number.isInteger(i)&&topics[i])start('skills-'+i,i);},
    });
  }
  function offerChallenge(host,id,index,label){
    // Homework follow-up keys are deliberately never converted to practice
    // IDs. Only an alternate question from the public practice bank can leave.
    if(!Number.isInteger(id)||!window.PeerQuestion.options(topics,id,index).length)return;
    window.ReviewProgress.challenge(host,()=>window.ChallengePicker.open({
      topics,skill:id,exclude:index,terms,
    }),label);
  }
  function leaveChallenge(){
    try{history.replaceState(history.state,'','#today');}catch{}
    mode='skills';home();
  }
  // Homework opens another example over the submitted solution. A public
  // class URL opens the exact same exercise as a standalone student page.
  function warmup(q,variant=0,source='homework',skill=null,revision=null){
    const standalone=source==='link';
    const preview=standalone&&!!skill;
    const parent=standalone?app:document.body;
    if(standalone){clear();session=null;reset.hidden=true;homeworkOpen=false;}
    const panel=add(parent,standalone?'section':'dialog','lesson warmup-panel');
    const view=window.WarmupView;
    const before=standalone?null:[state.marks,state.warmupMisses];
    const current=state,from=document.activeElement;
    let editing=false;
    const handoff=source==='feedback'&&revision?{
      number:revision.number,
      onEdit:()=>{
        if(!panel.open||state!==current||!from?.isConnected)return;
        editing=true;
        panel.close();
      }
    }:undefined;
    const close=preview?()=>{
      history.replaceState(null,'','#today');
      route();
    }:standalone?leaveChallenge:()=>panel.close();
    const back=standalone?'Today':source==='saved'?'Back to Saved':source==='mistakes'?'Back to Mistakes':
      source==='feedback'?'Back to feedback':'Back to homework';
    const render=v=>{
      if(!preview)nextExamples.set(skill?'skill/'+q:q,(v+1)%(skill?.items.length??4));
      view.render(panel,{q,skill,preview,variant:v,add,button,marks:skill?null:marks(),terms,state,save,check,close,back,revision:handoff,
        change:next=>{
          if(standalone&&!preview){
            const hash=new URL(window.Warmup.url(q,next)).hash;
            try{history.replaceState(history.state,'',hash);}catch{}
          }
          if(standalone)window.scrollTo(0,0);
          render(next);
        }});
    };
    if(!standalone){
      panel.setAttribute('aria-labelledby','warmup-title');
      panel.onclose=()=>{
        panel.remove();
        if(state!==current||!from?.isConnected)return;
        if(editing){revision.onEdit();return;}
        if(source==='homework'||source==='feedback'||(before[0]===state.marks&&before[1]===state.warmupMisses)){
          from.focus({preventScroll:true});return;
        }
        const y=window.scrollY;
        home();window.scrollTo(0,y);
        app.querySelector('.tabs [aria-pressed=true]')?.focus({preventScroll:true});
      };
      panel.showModal();
    }
    render(variant);
  }
  function openWarmup(preview=false){
    if(preview){
      const match=/^#skill\/(0|[1-9]\d?)$/.exec(location.hash);
      document.title='Quick practice · CS Learning';
      if(match){
        const id=Number(match[1]);
        const skill=id<24||networks.skills.includes(id)?skillFor(id):null;
        if(skill?.items.length)return warmup(id,0,'link',skill);
      }
    }
    const ref=!preview&&window.Warmup.parse(location.hash);
    if(ref)return warmup(ref.q,ref.variant,'link');
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    const notice=add(app,'section','lesson challenge-unavailable');
    add(notice,'h2','','This warm-up is unavailable');
    add(notice,'p','','Scan the code on the class board again.');
    button(notice,'primary','Go to Today',()=>{history.replaceState(null,'','#today');route();});
  }
  function openChallenge(){
    homeworkOpen=false;
    const row=window.PeerQuestion.parse(topics,location.hash);
    if(!row){
      clear();session=null;reset.hidden=true;
      const notice=add(app,'section','lesson challenge-unavailable');
      add(notice,'h2','','This challenge is unavailable');
      add(notice,'p','','Check that you have the full link or ask for another question.');
      button(notice,'primary','Go to Today',leaveChallenge);
      return;
    }
    // This view is disposable. Opening a link cannot replace a paused
    // activity, grade a task, or consume the first account import.
    slot='challenge';
    session={day:day(),title:'Friend challenge',ids:[row.skill],pos:0,results:[],
      item:row.index,optional:true,peerHint:row.hint};
    show();
  }
  // These small illustrations are local and selectable by topic, never by user input.
  const sketches=[
    'M5 9h9v14H5zM18 9h9v14h-9zM8 14l2-2v8M21 13q2-2 3 0v6q-1 2-3 0z',
    'M4 11h10M9 6v10M18 21h10M24 6L8 26',
    'M4 25L11 7l7 18M7 19h8M21 15q7-3 7 3v7m0-6c-9-1-9 10 0 5',
    'M4 6h24v20H4zM4 22l8-9 6 7 4-5 6 7M22 10a1.4 1.4 0 1 0 .01 0',
    'M4 13v6M8 9v14M12 5v22M16 11v10M20 7v18M24 10v12M28 14v4',
    'M5 6v20M27 6v20M8 16h5m-4-4 4 4-4 4M24 16h-5m4-4-4 4 4 4',
  ];
  function sketch(host,i){
    const ns='http://www.w3.org/2000/svg',tile=add(host,'span','tile');
    tile.dataset.colour=i%3;tile.setAttribute('aria-hidden','true');
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 32 32');
    path.setAttribute('d',sketches[i]||networks.sketches[i-6]);svg.append(path);tile.append(svg);
  }
  const cardTopic=id=>topics[Math.floor(id/10)];
  const concept=id=>cardTopic(id)?.cards[id%10];
  const reviewDates=ids=>ids.map(id=>window.GuestCards.entry(state,id)?.due).filter(Number.isInteger);
  const nextDate=due=>due===day()+1?'tomorrow':when(due);
  // Previous releases stored only ratings. Offer an unresolved "Again"
  // for revision without inventing a date for it or for old successes.
  function cardPlan(today){
    const rows=window.GuestCards.queue(state,today).filter(r=>currentCard(r.id));
    const due=rows.filter(r=>r.status==='due').map(r=>r.id);
    const earlier=Object.keys(state.cards).map(Number).filter(id=>Number.isInteger(id)&&id>=0&&concept(id)&&
      state.cards[id]===false&&!window.GuestCards.entry(state,id));
    const ready=due.concat(earlier.filter(currentCard));
    const paused=window.GoalCard.resume(state,today,topics,ready);
    const apply=window.GoalCard.application(state,topics);
    return {ready,paused,apply,next:rows.find(r=>r.status==='waiting')?.due};
  }
  function reviewCards(){
    if(day()!==renderedDay)return home();
    const {ready,paused}=cardPlan(renderedDay);
    if(paused){
      state.sessions.cardReview=paused;
      return start('cardReview');
    }
    if(!ready.length)return home();
    rebuildSession('cardReview',ready.slice(0,4),'Card review',[],true);
  }
  function openTab(id){
    mode=id;
    const dest=id==='cards'?'#flashcards':id==='mistakes'?'#mistakes':id==='saved'?'#saved':'#practice';
    // Do not add a history entry for each tab or change a file's pathname.
    const entry=profiles.cloud&&profiles.peek?.()==null
      ?{...history.state,browseChapter:state.chapter||1}:history.state;
    try{history.replaceState(entry,'',dest);}catch{}
  }
  function choosePractice(){
    openTab('skills');home();
    app.querySelector('.grid .unit')?.focus();
  }
  const pastMisses=()=>Object.values(state.pastScores||{}).filter(([score,max])=>score<max).length;
  function openBank(focusId=null,from='today'){
    clear();session=null;homeworkOpen=true;reset.hidden=true;
    document.title='Past papers · CS Learning';
    const path=id=>'#past-papers'+(id?'/'+id:'');
    const entry={bankFrom:from,bankChapter:state.chapter||1};
    const routeTo=id=>{
      if(id&&!/^9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?$/.test(id))return;
      try{history.replaceState(entry,'',path(id));}catch{}
    };
    routeTo(focusId);
    if(!profiles.cloud){
      const panel=add(app,'section','hw-panel');
      add(panel,'h1','','Past papers');
      add(panel,'p','','Sign in with your class account to practise Papers 1–4 and check your answers.');
      button(panel,'primary','Sign in to open past papers',()=>document.getElementById('profile').click());
      button(panel,'exit','‹ Today',backToToday);
      return;
    }
    window.PastPapers.mount(app,{
      course:window.ClassCloud.g12?'g12':'g11',teacher:false,focusId,
      history:state.pastScores||{},retryOnly:from==='mistakes',onQuestion:routeTo,
      homework:window.ClassCloud.g12?null:()=>openPapers(),
      back(){
        if(from==='mistakes')return backToMistakes();
        if(from==='today')return backToToday();
        openTab('skills');home();
        app.querySelector('.past-entry')?.focus();
      },
      save(id,score,max){
        if(!persistent||!profiles.cloud||!Number.isInteger(score)||score<0||
            !Number.isInteger(max)||max<1||max>75||score>max||
            !/^9618_(?:[sw]2[1-5]|s26)_[1-4][1-3]_q[1-9]\d?$/.test(id))return false;
        const before=state.pastScores;
        state.pastScores={...before,[id]:[score,max]};
        if(save())return true;
        state.pastScores=before;
        return false;
      }
    });
  }
  function bankLink(host,from){
    if(!window.PastPapers||!window.ClassCloud?.pastPapers)return;
    const b=button(host,'past-entry','',()=>openBank(null,from));
    add(b,'strong','','Past papers');
    add(b,'span','',from==='mistakes'?pastMisses()+' to revisit':'Papers 1–4 · 970 questions');
  }
  function openReview(topic,followUp){
    const fromToday=!!followUp||location.hash==='#review'&&history.state?.fromToday===true;
    const fromBook=!fromToday&&(!!topic||location.hash==='#review'&&history.state?.fromBook===true);
    const exit=()=>{
      if(fromToday){
        backToToday();
        const next=app.querySelector('.goal-extra:not([hidden])')||app.querySelector('.goal-row');
        next?.focus({preventScroll:true});return;
      }
      try{history.replaceState(null,'',fromBook?'#mistakes':'#practice');}catch{}
      openTab(fromBook?'mistakes':'skills');home();
      const source=fromBook?app.querySelector('.topic-misses summary'):app.querySelector('.topic-entry');
      if(source){
        source.scrollIntoView({block:'center'});
        source.focus({preventScroll:true});
      }else revealBook();
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    try{history.replaceState({fromBook,fromToday},'','#review');}catch{}
    review.mount(app,{state,add,button,save,day,exit,fromBook,topic,fromToday,followUp,
      cloud:profiles.cloud?window.ClassCloud:null});
  }
  // Leaving the round to propose a change must not finish the round twice.
  // Keep the existing DOM, including the rating receipt and question picker.
  function studioFromRound(target){
    const page={nodes:[...app.childNodes],session,slot,hash:location.hash,history:history.state,
      focus:document.activeElement,y:window.scrollY};
    openStudio(target,'skills',false,()=>{
      session=page.session;slot=page.slot;
      app.replaceChildren(...page.nodes);
      try{history.replaceState(page.history,'',page.hash||location.pathname+location.search);}catch{}
      const recommendation=app.querySelector('[data-recommend]');
      if(recommendation&&window.StudioLog.list(state).plays.some(p=>p.id.endsWith('@'+recommendation.dataset.recommend))){
        recommendation.closest('.studio-recommend')?.remove();
      }
      page.focus?.focus({preventScroll:true});window.scrollTo(0,page.y);
    });
  }
  function openStudio(target='#studio',source='skills',restore=false,returnRound){
    const fromList=['mistakes','saved','feed'].includes(source)&&target.startsWith('#studio/try/');
    if(!fromList&&!(source==='mine'&&target.startsWith('#studio/class/')))source='skills';
    const remember=result=>{
      try{history.replaceState({studioPage:target,studioSource:source,studioResult:result},'',target);}catch{}
    };
    const exit=()=>{
      if(source==='feed'||source==='mine')return openStudio('#studio/'+source,'skills',false,returnRound);
      if(returnRound)return returnRound();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const item=source==='mistakes'?[...app.querySelectorAll('[data-retry-studio]')].find(
        row=>target==='#studio/try/'+row.dataset.retryStudio):null;
      if(item){
        item.closest('details').open=true;
        item.scrollIntoView({block:'center'});
      }else revealBook();
      const tile=source==='skills'?app.querySelector('[data-studio]'):null;
      (item||tile||app.querySelector('.tabs [aria-pressed=true]'))?.focus({preventScroll:true});
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    remember(false);
    const drafts=window.StudioDrafts.drafts((profiles.cloud?'account:':'guest:')+profiles.id);
    const open=(next,from,view)=>openStudio(next,from,view,returnRound);
    const profile=state;
    studio.mount(app,{target,source,restore,remember,open,exit,drafts,add,button,sketch,returnRound,
      view:studioViews.get(profile),rememberView:view=>studioViews.set(profile,view),
      marks:marks(),state,day,persistent,topics,terms,check,cloud:profiles.cloud&&!window.ClassCloud?.g12?window.ClassCloud:null,
      save:()=>!persistent||save()});
  }
  function openLab(id,source='skills',view,initial){
    if(!['saved','mistakes','today'].includes(source)||!Number.isInteger(id))source='skills';
    const target=labs.slug(id);
    if(!target)return;
    function remember(labView){
      try{history.replaceState({labFrom:source,labView,labTarget:target},'',target);}catch{}
    }
    const exit=()=>{
      if(source==='today')return backToToday();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const row=source==='mistakes'?app.querySelector('[data-retry-lab="'+id+'"]'):null;
      const tile=source==='skills'?app.querySelector('[data-lab="menu"]'):null;
      if(row){
        row.closest('details').open=true;
        row.scrollIntoView({block:'center'});
      }else revealBook();
      (row||tile||app.querySelector('.tabs [aria-pressed=true]'))?.focus({preventScroll:true});
    };
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    remember(view);
    labs.render(app,{state,id,source,open:openLab,exit,view,initial,remember,add,button,marks:marks(),day,persistent,
      save:()=>!persistent||save()});
  }
  function openCase(kind,id,source=mode,restore=false){
    if(!['skills','saved','mistakes','today'].includes(source))source='skills';
    const number=id??cases.next(state,kind,day())??0;
    const target=cases.hash(kind,number);
    if(!target)return;
    const launch=(name,index)=>openCase(name,index,source);
    const exit=()=>{
      if(source==='today')return backToToday();
      try{history.replaceState(null,'');}catch{}
      openTab(source);home();
      const tile=source==='skills'?app.querySelector('[data-case="'+kind+'"]'):null;
      const row=source==='mistakes'?app.querySelector('[data-retry-case="'+kind[0]+number+'"]'):null;
      if(row)row.closest('details').open=true;
      const focus=row||tile||app.querySelector('.tabs [aria-pressed=true]');
      if(row)row.scrollIntoView({block:'center'});else revealBook();
      focus?.focus({preventScroll:true});
    };
    try{history.replaceState({caseFrom:source},'',target);}catch{}
    clear();session=null;reset.hidden=true;homeworkOpen=false;
    // Only remember which view to restore in this history entry. A reload
    // reads the active profile's score and the public explanation.
    const showResult=()=>{
      try{history.replaceState({caseFrom:source,caseDone:target},'');}catch{}
    };
    cases.render(app,{state,mode:kind,id:number,source,exit,launch,marks:marks(),terms,day,persistent,restore,showResult,
      save:()=>!persistent||save()});
  }
  function cardToolbar(plan){
    const {paused,apply}=plan;
    const ids=plan.ready.slice(0,4);
    const remaining=paused?paused.ids.length-paused.pos:ids.length;
    const strip=add(app,'div','deck-bar');
    if(!remaining&&!apply){
      add(strip,'p','',plan.next?'Next review '+nextDate(plan.next)+'. You can revisit any deck now.':
        'Recall the idea, flip the card, then rate your memory.');
      return;
    }
    const hint=add(strip,'div');
    if(remaining){
      add(hint,'strong','',paused?'Resume '+trackName(Math.floor(paused.ids[0]/10)*4)+' review':plan.ready.length+(plan.ready.length===1?' card ready':' cards ready'));
      add(hint,'small','',paused?remaining+(remaining===1?' card left':' cards left'):'One short round · '+ids.length+(ids.length===1?' card':' cards'));
      button(strip,'small-btn',paused?'Continue':'Review cards',reviewCards);
    }else{
      add(hint,'strong','','Finish your '+trackName(apply.ids[0])+' question');
      add(hint,'small','',skillFor(apply.ids[0]).name);
      button(strip,'small-btn','Resume',()=>start('apply'));
    }
  }
  // Display programming as a separate strand without changing chapter
  // numbers, saved topic indices or the order of existing Paper 3 skills.
  function topicList(container,render){
    const indices=topics.map((_,i)=>i).filter(currentTopic);
    if(state.chapter!==3||!indices.some(i=>i>=21)){
      indices.forEach(i=>render(topics[i],i));
      return;
    }
    container.classList.add('g12-units');
    for(const [name,programming] of [['Programming',true],['Paper 3',false]]){
      add(container,'h2','strand',name);
      for(const i of indices)if((i>=21)===programming)render(topics[i],i);
      if(programming&&mode==='skills')reviewList=window.G12Recall?.shelf(container,{add,button,state,save,today:day,
        changed:()=>dailyReview?.()});
    }
  }
  function decks(plan){
    cardToolbar(plan);
    if(state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12){
      window.P3Round?.mount(app,{state,save,today:day});
      window.PaperCardShelf?.mount(app,{add,button,state,save,today:day});
    }
    const grid=add(app,'section','decks');
    grid.setAttribute('aria-label','Flashcard decks');
    topicList(grid,(topic,i)=>{
      const k='cards-'+i;
      const total=topic.cards.length,known=count('cards',i);
      const ready=plan.ready.filter(id=>Math.floor(id/10)===i).length;
      const b=button(grid,'deck','',()=>start(k,i));
      sketch(b,i);
      const detail=add(b,'span','detail');
      add(detail,'strong','',topic.name);
      add(detail,'span','deck-info',known+' of '+total+' recalled');
      const session=state.sessions[k];
      if(session||ready)add(b,'span','deck-state',session?'Resume':ready+' ready');
      else add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
  }
  function flashcard(panel,id){
    const card=concept(id);
    const article=add(panel,'article','memory');
    article.dataset.colour=Math.floor(id/10)%3;
    const top=add(article,'div','memory-top');
    const subject=add(top,'div','memory-subject');
    sketch(subject,Math.floor(id/10));
    add(subject,'span','',cardTopic(id).name);
    marks().mount(top,{kind:'card',id},{compact:true});
    const prompt=add(article,'h2');
    terms(prompt,card.front);
    const turn=add(article,'div','memory-turn');
    const help=add(turn,'p','',session.catchUp?'Review this card, then answer three questions.':'Think of your answer first.');
    const flip=button(turn,'primary','Show answer',()=>{
      turn.replaceChildren();article.classList.add('turned');
      const back=add(turn,'div','memory-back');
      const answer=add(back,'p');
      terms(answer,card.back);
      answer.tabIndex=-1;
      add(turn,'p','rate-prompt','Did you remember it?');
      const row=add(turn,'div','pair');
      for(const [known,text] of [[false,'Again'],[true,'Got it']]){
        button(row,known?'primary':'secondary',text,()=>{
          if(!row.isConnected)return;
          if(session.catchUp&&session.day!==day())return home();
          if(!rateCard(id,known)){
            row.replaceChildren();add(row,'p','error','Check the date on this device before rating.');
            return;
          }
          session.results.push(known);
          if(slot==='saved'){save();return backToSaved();}
          advance();
        });
      }
      answer.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    });
    prompt.id='recall-front';
    help.id='recall-first';
    flip.setAttribute('aria-describedby','recall-front recall-first');
    flip.focus({preventScroll:true});
  }
  function rateCard(id,known){
    const today=day(),missedBefore=state.cards[id]===false;
    const prior=sceneProgress();
    if(!window.GuestCards.record(state,id,today,known))return false;
    state.goalCards=window.GuestCards.calendar(state,today);
    rememberScenes(prior);
    if(!known||missedBefore){
      state.cardMisses??={};
      state.cardMisses[id]=true;
    }
    return true;
  }
  // Explicit concept → application links. Some cards have no equivalent
  // numerical task. Never assume the card number is a skill index.
  const transfer=new Map([
    [0,0],[1,1],[2,2],[3,3],                   // Storage, binary, hex, BCD
    [10,4],[11,6],[12,5],[13,7],               // Sign and overflow
    [20,8],[22,10],                            // ASCII letters, UTF-8
    [30,12],[31,14],[33,13],                   // Depth, bitmap header, vectors
    [40,16],[41,17],[42,16],[43,18],           // Samples and channels
    [50,22],[51,21],[52,20],                   // Dictionary and RLE
    ...networks.links
  ]);
  function cardFinish(end,ids,missed){
    const recalled=ids.length-missed.length;
    add(end,'h2','',missed.length?'Round complete':'All recalled');
    const dates=reviewDates(ids);
    const whenNext=dates.length?' · Next review '+nextDate(Math.min(...dates)):'';
    add(end,'p','',recalled+' of '+ids.length+' recalled'+whenNext);
    const candidates=ids.filter(id=>transfer.has(id)).map(id=>transfer.get(id));
    const pending=window.GoalCard.application(state,topics)?.ids[0];
    const active=candidates.filter(id=>!mastered(id));
    const target=pending??active.find(id=>!state.passed[id])??active[0];
    let action=false;
    if(missed.length){
      button(end,'primary','Review '+missed.length+(missed.length===1?' card':' cards'),()=>{
        rebuildSession(slot,missed,'Review',[],true);
      });
      action=true;
    }else if(target!==undefined&&(pending===undefined||candidates.includes(pending))){
      const id=pending??target;
      add(end,'div','try-hint',skillFor(id).name+' · Instant feedback');
      button(end,'primary',pending===undefined?'Try one question':'Resume question',()=>{
        if(pending!==undefined)return start('apply');
        rebuildSession('apply',[id],'Apply it');
      });
      action=true;
    }
    const fromBook=slot==='cardMistake';
    button(end,action?'exit':'primary',fromBook?'Back to mistakes':fromGoalReview?'Back to today':'Back to flashcards',
      fromBook?backToMistakes:fromGoalReview?backToToday:backToDeck);
  }
  function backToDeck(){
    openTab('cards');home();
    const target=app.querySelector('.deck-bar')||app.querySelector('.decks');
    target?.scrollIntoView({block:'nearest'});
  }
  const assignment=window.WeekOne;
  // Numeric IDs remain the original practice bank. String IDs refer to
  // separate follow-ups, so a recap never substitutes a similar skill.
  const followSkills=new Map(assignment.items.map((item,i)=>[item.id,{
    number:i+1,name:'Homework Q'+(i+1)+' · '+item.topic,items:window.GuestTransfer.items[item.id],
  }]));
  const followRows=()=>window.GuestFollowUp.rows(state,day());
  const deadline='2026-12-30T23:59:59.999+08:00';
  const assignmentState=()=>state.homework?.id===assignment.id?state.homework:null;
  const homeworkVersions=()=>assignmentState()?.versions||[];
  const latestVersion=()=>homeworkVersions().at(-1);
  const codePrompts=new Set([...networks.topics.slice(15,18),...networks.topics.slice(27,29)].flatMap(topic=>
    topic.skills.flatMap(s=>s.items.flatMap(q=>[q.prompt,q.check?.prompt]))).filter(Boolean));
  function terms(owner,txt){
    if(codePrompts.has(txt)&&txt.includes('\n')){
      const first=txt.indexOf('\n');
      window.TermHelp.render(owner,txt.slice(0,first));
      const block=add(owner,'code','review-code');
      for(const line of txt.slice(first+1).split('\n'))add(block,'span','',line);
      return;
    }
    window.ExamLayout.render(owner,txt,window.TermHelp.render);
    // A glossary button must stay with its value, even on a narrow screen.
    for(const unit of owner.querySelectorAll('.term-help-word')){
      if(!/^(kHz|Hz|ms|KiB|MiB|kB|MB)$/.test(unit.textContent))continue;
      const before=unit.previousSibling;
      if(before?.nodeType!==Node.TEXT_NODE)continue;
      const value=before.data.match(/\b\d{1,6}(?:\.\d+)?[ \t]*$/);
      if(!value)continue;
      const text=before.splitText(value.index);
      const quantity=document.createElement('span');
      quantity.className='question-quantity';
      text.replaceWith(quantity);quantity.append(text,unit);
    }
  }
  function exportHomework(){
    const profile=profiles.id;
    try{
      // Read the committed receipt. Never export a draft, free text, the
      // answer key, scores, local practice history or other profiles.
      const stored=JSON.parse(profiles.peek());
      const h=stored?.homework;
      if(!profile||h?.id!==assignment.id||!h.versions?.length||
         JSON.stringify(h.versions)!==JSON.stringify(homeworkVersions()))throw Error();
      const versions=h.versions.map((row,i)=>{
        const {submitted,version}=row;
        if(version!==i+1||new Date(submitted).toISOString()!==submitted)throw Error();
        const answers={};
        for(const q of assignment.items){
          const a=row.answers[q.id];
          if(typeof a!=='string'||assignment.validate(q.id,a))throw Error();
          answers[q.id]=a;
        }
        return {version,submitted,answers};
      });
      const record={format:'cs-learning-homework-v1',assignment:assignment.id,profile,versions};
      const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
      const a=add(document.body,'a');
      a.href=url;a.download=profile+'-week-01-v'+versions.length+'.json';a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return true;
    }catch{
      profiles.alert('Could not verify the stored submission. Reload this profile and try again.');
      return false;
    }
  }
  function openHomework(target){
    if(window.ClassCloud?.g12)return openG12();
    const openItem=typeof target==='string'&&assignment.items.some(item=>item.id===target)?target:undefined;
    const fromGuide=guideStep();
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    if(location.hash!=='#short-answers'){
      try{history.pushState({source:mode},'','#short-answers');}catch{}
    }
    window.GuestHomework.mount(app,{state,save,day,terms,deadline,profile:profiles.id,download:exportHomework,
      account:profiles.cloud?profiles:null,marks:marks(),openItem,warmup:q=>warmup(q,nextExamples.get(q)??1),
      backLabel:openItem?'Back to Saved':undefined,
      home:()=>{
        if(openItem)return backToSaved();
        if(fromGuide)history.replaceState(history.state,'','#today');
        else openTab(mode);
        home();
      },
      openMistakes:()=>{openTab('mistakes');home();revealBook();}
    });
  }
  const paperIndex=id=>assignment.items.findIndex(item=>('9618_'+item.id).startsWith(id+'_'));
  function relatedPaperPractice(id,version,target,revision){
    if(target!==undefined){
      if(!window.PaperFocus.name(target))return false;
      const skill=skillFor(target);
      // A quick check should not reveal a paused prompt or the variant
      // that the daily rotation would give this learner next.
      const reserved=new Set([state.recent[target],window.GuestRecall.pick(state,target,day(),skill.items.length)]);
      reserved.add(window.PaperFocus.example(state,target,day(),skill.items.length));
      for(const round of Object.values(state.sessions)){
        if(!round||round.cards)continue;
        if(round.ids?.[round.pos]===target)reserved.add(round.item);
        reserved.add(round.variants?.[target]);
      }
      const items=skill.items.filter((_,i)=>!reserved.has(i));
      if(!items.length)return false;
      const index=(nextExamples.get('skill/'+target)??0)%items.length;
      const indices=items.map(item=>skill.items.indexOf(item));
      return warmup(target,index,'feedback',{name:skill.name,items,indices},revision);
    }
    const q=paperIndex(id);
    if(q<0||!window.Warmup?.items[q])return false;
    warmup(q,nextExamples.get(q)??1,'feedback',null,revision);
  }
  let paperDraft=null;
  function paperDraftFor({version,gaps}){
    const draft=paperDraft;
    if(!draft||draft.owner!==profiles||draft.profile!==profiles.id||draft.version!==version||
      gaps?.length!==draft.ids.length||gaps.some(g=>!draft.ids.includes(g.id)))return null;
    return draft;
  }
  // The signed-in class owns the assignment. Choosing a study track only
  // changes practice. Remember the return view without writing a profile.
  function enterHomework(target,book){
    if(location.hash===target)return;
    const entry=profiles.cloud?{homeworkChapter:state.chapter||1,fromMistakes:!!book}:null;
    try{history.pushState(entry,'',target);}catch{}
  }
  function leaveHomework(book){
    const chapter=profiles.cloud&&history.state?.homeworkChapter;
    if(chapter>=2&&networks.labelFor(chapter))state.chapter=chapter;
    else if(chapter===1)delete state.chapter;
    if(book||profiles.cloud&&history.state?.fromMistakes){
      history.replaceState(null,'','#mistakes');return backToMistakes();
    }
    mode='skills';
    const hash=state.chapter?networks.hashFor(state.chapter):window.ClassCloud?.g12?'#chapter-1':'#today';
    try{history.replaceState(null,'',hash);}catch{}
    home();
  }
  function openPapers(local=false,focus=null,resume=null){
    if(!local&&window.ClassCloud?.g12)return openG12();
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    const target=local?'#paper-file':'#homework';
    enterHomework(target,focus);
    document.title='Week 1 · Original questions';
    const back=()=>leaveHomework(focus);
    const classGate=!local&&!profiles.cloud&&!!window.G12Homework&&!!window.ClassCloud;
    if(!local&&!profiles.cloud){
      const panel=add(app,'section','hw-week');
      button(panel,'exit','‹ Today',back);
      const box=add(panel,'div','hw-panel paper-gate');
      if(classGate)document.title='Week 1 · Class homework';
      add(box,'div','eyebrow',classGate?'Week 1':'G11 · Week 1');
      add(box,'h1','',classGate?'Class homework':'Original past papers');
      if(classGate){
        const list=add(box,'ul','paper-classes');
        for(const [grade,title,total,amount] of [['G11','Original past papers',52,8],['G12','Library systems',30,6]]){
          const row=add(list,'li','');
          add(row,'strong','',grade);
          const info=add(row,'span','',title);
          add(info,'small','',amount+' questions');
          add(row,'span','paper-total',total+' marks');
        }
      }else add(box,'p','','8 full questions · 52 marks');
      if(window.ClassCloud){
        add(box,'p','','Your student code opens the right assignment for your class.');
        button(box,'primary','Sign in to open homework',()=>document.getElementById('profile').click());
        if(classGate)window.AnswerEditors?.credit(box,'Notes and answer tools');
      }
      if(!classGate)button(box,'exit','Open a G11 paper file from your teacher',()=>openPapers(true));
    }else{
      const owner=profiles,profile=profiles.id;
      window.PaperPack.render(app,{add,button,back,profile,storageKey:profileKey(),resume,
        cloud:local?null:window.ClassCloud.paperWork(),focus,practise:relatedPaperPractice,
        progress:info=>{
          if(!local&&profiles===owner&&profile===profiles.id)paperDraft=info?{...info,owner,profile}:null;
        },
        recall:(panel,{skill,stamp})=>paperCheck(panel,skill,Math.floor((Date.parse(stamp)+28800000)/86400000),'paper')});
    }
    if(!local&&profiles.cloud&&!focus)window.WeeklyStudent?.entry(app,()=>{
      if(window.PaperPack.prepareLeave())openWeekly();
    });
    if(!local){
      const old=add(app,'details','paper-legacy');
      add(old,'summary','',classGate?'Paper files & earlier work':'Earlier short answers');
      if(classGate)button(old,'exit','Open a G11 paper file from your teacher',()=>openPapers(true));
      add(old,'p','','The original eight short exercises have a separate history. They do not count towards the full papers.');
      button(old,'exit','View short exercises and submissions',()=>{
        if(window.PaperPack.prepareLeave())openHomework();
      });
    }
  }
  let refreshPapers=null,refreshWeeks=null,homePaper=null;
  function offerExample(host,q,options){
    if(!profiles.cloud||!window.ClassCloud?.g12)return;
    return window.G12Recall?.offer(host,q,{...options,state,save,today:day,add,button});
  }
  function openG12(focus=null){
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    enterHomework('#g12-homework',focus?.book);
    if(!focus&&(history.state?.fromMistakes||history.state?.g12FromMistakes)&&window.ClassCloud?.g12){
      focus={book:true};
    }
    document.title='G12 homework · Library systems';
    window.G12Homework.mount(app,{add,button,focus,example:offerExample,back:()=>leaveHomework(focus?.book)});
    if(profiles.cloud&&!focus)window.WeeklyStudent?.entry(app,async()=>{
      if(await window.G12Homework.prepareLeave()&&window.G12Homework.active)openWeekly();
    });
  }
  function openWeekly(key=null,check=null){
    clear();reset.hidden=true;homeworkOpen=true;session=null;
    const grade=window.ClassCloud.g12?'g12':'g11';
    const routeFor=id=>id?'#weekly/'+grade+'/'+id:'#weekly';
    if(key!=='wrong-class')enterHomework(routeFor(key),false);
    document.title='Weekly assignments · CS Learning';
    window.WeeklyStudent.mount(app,()=>leaveHomework(false),key,check,id=>{
      if(homeworkOpen&&location.hash.startsWith('#weekly')&&location.hash!==routeFor(id))
        history.replaceState(history.state,'',routeFor(id));
    });
  }
  function homeworkEntry(refreshPlan){
    const signed=profiles.cloud&&window.WeeklyStudent?.today;
    const holder=signed?add(app,'div','wk-home'):app;
    if(window.G12Homework&&(window.ClassCloud?.g12||!profiles.cloud&&state.chapter===3)){
      const page=homePaper={};
      refreshPapers=window.G12Homework.tile(holder,{add,button,open:openG12,onOverview(summary){
        if(page!==homePaper||page.starting||!profiles.cloud||!window.ClassCloud.g12)return;
        page.summary=summary;
        refreshPlan?.();
      }});
      if(signed)refreshWeeks=window.WeeklyStudent.today(holder,openWeekly);
      return;
    }
    const row=add(holder,'section','week-entry');
    const info=add(row,'div','week-info');
    const title=add(info,'div','week-label');
    add(title,'strong','','G11 homework · Week 1');
    const badge=add(title,'span','week-ok','52 marks');
    add(info,'h2','','Original past papers');
    const line=add(info,'p','','8 full questions · 9618 Paper 1');
    let resume='draft';
    const action=button(row,'small-btn','Open homework →',()=>openPapers(false,null,resume));
    if(!profiles.cloud||!window.ClassCloud?.paperStatus)return;
    if(signed)refreshWeeks=window.WeeklyStudent.today(holder,openWeekly);
    const due=window.WeekOneStudent?.due;
    const reminder=due&&add(info,'p','week-due-note',due);
    const page=homePaper={};
    const labels=(status,message,cta,attention=false)=>{
      badge.textContent=status;line.textContent=message;action.textContent=cta+' →';
      if(reminder)reminder.hidden=!attention&&!!page.summary?.version;
      row.classList.toggle('week-draft',attention);
    };
    function present(summary){
      const local=window.PaperPack.draftInfo(profiles.id,profileKey(),Object.keys(window.ClassCloud.paperMaxima));
      resume=null;
      if(!summary){
        labels('Check status',local?.question?'Draft on this device · Receipt unavailable':'Could not verify your submission.','Check homework',true);
        return;
      }
      const {version,total,gaps,received}=summary;
      if(local?.unavailable){
        labels('Check draft',(version?'V'+version+' received · ':'')+'Local draft unavailable','Open homework',true);
        return;
      }
      if(local){
        if(version>=10){
          labels('Limit reached','V10 received · Local edits not submitted','View versions',true);
          return;
        }
        resume='draft';
        if(local.base!==version){
          labels('Check draft',(version?'V'+version+' received · ':'')+'Compare with this device','Review draft',true);
          return;
        }
        const draft=paperDraftFor(summary);
        if(draft)resume=version;
        const next=draft?draft.resume==null?'Review draft':'Continue · Q'+(draft.resume+1):'Continue · Q'+local.question;
        const progress=draft?draft.edited.length+' of '+gaps.length+' revised':'Draft on this device';
        labels(version?'V'+(version+1)+' not submitted':'Not submitted',version?'V'+version+' received · '+progress:
          'Draft on this device · '+local.answered+' of 8 started',next,true);
        return;
      }
      if(summary.draftVersion===version+1&&version<10){
        resume='draft';
        labels(version?'V'+(version+1)+' not submitted':'Not submitted',
          (version?'V'+version+' received · ':'')+'Private account draft','Continue draft',true);
        return;
      }
      if(!version){
        labels('52 marks','8 full questions · 9618 Paper 1','Open homework');return;
      }
      const time=window.WeekOneStudent?.receipt(received)||'Received · '+(window.PaperPack.receivedAt(received)||'Awaiting feedback');
      const result=!gaps?'':gaps.length?' · '+gaps.length+' to review':' · Full marks';
      labels(gaps?total+' / 52':'Submitted','V'+version+' · '+time+result,gaps?'View feedback':'View submission');
    }
    const update=refreshPapers=async(fresh=false)=>{
      if(!row.isConnected)return;
      if(page.pending&&!fresh)return;
      const pending=page.pending=window.ClassCloud.paperStatus(fresh===true);
      try{
        const summary=await pending;
        if(!row.isConnected||homePaper!==page||pending!==page.pending)return;
        page.summary=summary;
        present(summary);
      }catch{
        if(!row.isConnected||homePaper!==page||pending!==page.pending)return;
        page.summary=null;present(null);
      }finally{
        if(page.pending===pending){
          page.pending=null;
          if(homePaper===page&&!page.starting)refreshPlan?.();
        }
      }
    };
    update();
  }
  // Keep lesson evidence separate from the grade. A dated attempt can only
  // describe this skill, never the student's performance on a whole paper.
  function paperCheck(host,skill,returnedDay,place){
    const programming=window.ClassCloud?.g12&&skill>=84&&skill<96;
    const name=programming?skillFor(skill)?.name:window.PaperFocus.name(skill);
    if(!profiles.cloud||!name)return;
    const today=day(),report=window.PaperFocus.recall(state,skill,returnedDay,today);
    if(!report||(!report.day&&(place!=='paper'||today!==returnedDay))||place==='finish'&&report.day!==today)return;
    const {status}=report;
    const date=report.day===today?'Today':report.day===today-1?'Yesterday':
      new Date(report.day*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
    const label={
      none:'Daily checks count from tomorrow.',
      miss:'Try again from memory',helped:'Correct with a hint',
      unknown:'Correct · Hint use unknown',independent:'Correct without a hint',
      retained:'You solved two examples on different days without hints.'
    }[status];
    const good=status==='independent'||status==='retained';
    const box=add(host,'div','paper-check check-'+place+(good?' checked':''));
    if(place==='book'){
      add(box,'span','',(programming?'Daily three · ':'')+name+' · '+label);
      return;
    }
    const title=place==='finish'?name:'Daily three · '+name;
    add(box,'strong','',title);
    add(box,'span','',!report.day||place==='finish'||status==='retained'?label:date+' · '+label);
  }
  function paperMistakes(wrap,total,other){
    // Quick examples are on the device. Only the signed-in course's
    // feedback and class cards have remote lookups.
    const reports=new Map();
    total.setAttribute('role','status');
    const report=key=>(visible,count)=>{
      reports.set(key,{visible,count});
      if(key==='examples'||key==='network')dailyReview?.();
      const groups=[...reports.values()];
      total.textContent=(other+groups.reduce((n,r)=>n+r.count,0))+' to revisit';
      const empty=wrap.querySelector('.empty-book');
      if(empty)empty.hidden=groups.length<(profiles.cloud&&window.ClassCloud?.g12&&window.P3Round?5:4)||groups.some(r=>r.visible);
    };
    const refreshNetwork=window.NetworkExplain.mistakes(wrap,{state,save,today:day,add,button,report:report('network'),
      returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
    const reportQuick=report('examples');
    const refreshQuick=window.G12Recall?.mistakes(wrap,{state,save,today:day,add,button,
      report:reportQuick,returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
    if(!refreshQuick)reportQuick(false,0);
    reviewList=state.chapter===2?refreshNetwork:refreshQuick;
    if(profiles.cloud&&window.ClassCloud?.g12){
      const entry=refreshPapers;
      const refresh=window.G12Homework.mistakes(wrap,{add,button,open:openG12,total,other,report:report('work'),
        practice:(row,data,q)=>{
          offerExample(row,q,{refresh:refreshQuick,review:()=>openG12({id:q.id,version:data.version,book:true})});
          const skill=window.G12Focus.recent(data,q,state,day());
          if(skill!==null)paperCheck(row,skill,data.returnedDay,'book');
        }});
      window.P3Round?.mount(wrap,{state,save,today:day,report:report('round')});
      const reportCards=report('cards');
      if(window.PaperCardShelf)window.PaperCardShelf.mount(wrap,{add,button,state,save,today:day,
        when,report:reportCards,returnFocus:()=>app.querySelector('[data-tab="mistakes"]')?.focus({preventScroll:true})});
      else reportCards(false,0);
      refreshPapers=()=>{entry?.();refresh();};
      return;
    }
    report('cards')(false,0);
    const reportWork=report('work');
    if(!profiles.cloud||!window.ClassCloud?.paperStatus){
      reportWork(false,0);
      return;
    }
    const group=add(wrap,'details','book-group paper-misses');
    group.hidden=true;
    const updateEntry=refreshPapers;
    let last='';
    const update=refreshPapers=async(fresh=false)=>{
      updateEntry?.(fresh);
      if(!group.isConnected)return;
      try{
        const {version,gaps=[],returnedDay}=await window.ClassCloud.paperStatus();
        if(!group.isConnected||refreshPapers!==update)return;
        const draft=paperDraftFor({version,gaps});
        const key=JSON.stringify([version,gaps,returnedDay,draft?.edited]);
        if(last===key)return;
        last=key;
        reportWork(gaps.length>0,gaps.length);
        group.replaceChildren();group.hidden=!gaps.length;
        if(!gaps.length)return;
        group.open=true;
        add(group,'summary','','Original papers · '+gaps.length+' to review');
        for(const {id,mark,max,skill} of gaps){
          const q=paperIndex(id);
          const row=add(group,'article','mistake');
          const line=add(row,'div','book-line'),copy=add(line,'div');
          const [,series,paper]=id.split('_');
          add(copy,'strong','',(q<0?'Paper':'Question '+(q+1))+' · '+mark+' / '+max);
          add(copy,'span','book-date',(series[0]==='s'?'Jun':'Nov')+' 20'+series.slice(1)+' · Paper '+paper+' · V'+version+
            (draft?.edited.includes(id)?' · Draft edited':''));
          const go=button(line,'small-btn','Review',()=>openPapers(false,{version,id}));
          go.setAttribute('aria-label','Review feedback for question '+(q+1)+', version '+version);
          paperCheck(row,skill,returnedDay,'book');
        }
      }catch{
        if(group.isConnected&&!last){
          reportWork(true,0);
          group.hidden=false;
          group.replaceChildren();
          add(group,'summary','','Paper feedback unavailable');
          button(group,'small-btn','Open homework',()=>openPapers());
        }
      }
    };
    update();
  }
  function homeworkIssues(){
    const versions=homeworkVersions(),last=latestVersion();
    if(!last)return [];
    return followRows().map(follow=>{
      const item=assignment.items[follow.number-1];
      const failed=versions.filter(v=>!assignment.check(item.id,v.answers[item.id]));
      const retried=state.hwRetry?.[item.id];
      const practised=!!(retried?.correct&&retried.version===last.version);
      return {item,last,failed:failed.at(-1),correct:follow.corrected,practised,follow};
    });
  }
  const needsWork=r=>!r.correct||r.follow.status!=='kept'||r.follow.misses.some(m=>!m.corrected);
  function retryHomework(item,version){
    clear();session=null;reset.hidden=true;
    const panel=add(app,'section','lesson');
    button(panel,'exit','‹ Mistakes',()=>returnToBook(item.id));
    const area=add(panel,'article','question');
    add(area,'div','eyebrow','Homework Q'+skillFor(item.id).number+' · Original question');
    terms(add(area,'h2'),item.prompt);
    add(area,'p','review-context',item.source);
    const form=add(area,'form');
    const field=add(form,'label','field');
    const a=add(field,'input');a.maxLength=32;a.autocomplete='off';
    a.setAttribute('aria-label','Your answer');a.spellcheck=false;
    if(/^\d+ bits$/.test(item.format))window.ExamLayout.input(a,item.answer.length);
    add(field,'span','',item.format);
    const error=add(form,'p','error');error.setAttribute('role','status');
    add(form,'button','primary','Check answer').type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      const msg=assignment.validate(item.id,a.value);
      if(msg){error.textContent=msg;a.focus();return;}
      const correct=assignment.check(item.id,a.value);
      state.hwRetry??={};
      state.hwRetry[item.id]={version,correct,day:day()};save();
      form.remove();
      const result=add(area,'div','feedback '+(correct?'yes':'no'));
      window.ExamLayout.answer(add(result,'strong','',correct?'Correct':'Answer · '+item.answer),item);
      add(result,'p','',item.explanation);
      add(area,'p','unchanged','Your submitted answers are unchanged. Edit homework to submit a correction.');
      button(area,'primary','Back to mistakes',()=>returnToBook(item.id)).focus({preventScroll:true});
      button(area,'exit','Open homework',openHomework);
    };
  }
  function revealBook(){
    const tabs=app.querySelector('.head');
    if(tabs)tabs.scrollIntoView({block:'start'});
  }
  function backToMistakes(){
    openTab('mistakes');home();revealBook();
  }
  function missedCards(){
    const list=[];
    topics.forEach((t,i)=>t.cards.forEach((c,k)=>{
      const id=10*i+k;
      if(state.cards[id]===false||state.cardMisses?.[id]!=null)list.push(id);
    }));
    return list;
  }
  function personalIssues(wrap,work,cards){
    const cleared=work.filter(r=>r.correct).length;
    const learned=cards.filter(id=>state.cards[id]).length;
    if(work.length){
      const group=add(wrap,'details','book-group');
      group.open=work.some(r=>!r.correct||r.follow.status==='due'||r.follow.misses.some(m=>!m.corrected));
      add(group,'summary','','Homework · '+(work.length-cleared)+' to correct'+(cleared?' · '+cleared+' corrected':''));
      add(group,'p','book-tip','Daily three revisits one homework skill at a time. Reviews and retries leave submitted answers unchanged.');
      for(const {item,last,failed,correct,practised,follow} of work){
        const row=add(group,'article','mistake');
        row.dataset.skill=item.id;
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','','Q'+follow.number+' · '+item.topic);
        add(copy,'span','book-date',correct?'Corrected in V'+last.version:
          practised?'Correct in practice · V'+last.version+' unchanged':'Missed in V'+last.version);
        const due=follow.status==='due';
        window.ReviewProgress.steps(copy,follow,when);
        const retry=()=>retryHomework(item,last.version);
        if(due)button(line,'small-btn','Review',()=>rebuildSession('single',[item.id],'Homework review',[item.id]));
        else button(line,'small-btn','Retry',retry);
        const review=add(row,'details');
        add(review,'summary','','Original question · V'+failed.version);
        add(review,'p','',item.source);
        terms(add(review,'p'),item.prompt);
        add(review,'p','', 'Your answer · '+failed.answers[item.id]+'   /   Correct · '+item.answer);
        add(review,'p','solution',item.explanation);
        if(due)button(review,'small-btn','Retry original',retry);
        if(follow.misses.length){
          const fixed=follow.misses.filter(m=>m.corrected).length;
          const label='Practice · '+(fixed===follow.misses.length?fixed+' corrected':(follow.misses.length-fixed)+' to retry');
          missedExamples(row,item.id,follow.misses,label);
        }
      }
    }
    if(cards.length){
      const group=add(wrap,'details','book-group');
      group.open=learned<cards.length&&!work.some(r=>!r.correct);
      add(group,'summary','','Flashcards · '+(cards.length-learned)+' to recall'+(learned?' · '+learned+' recalled':''));
      add(group,'p','book-tip','Cards you rated Again. Your self-ratings stay separate from marks.');
      for(const id of cards.sort((a,b)=>Number(!!state.cards[a])-Number(!!state.cards[b]))){
        const row=add(group,'article','mistake memory-miss');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',concept(id).front);
        const due=window.GuestCards.entry(state,id)?.due;
        add(copy,'span','book-date',cardTopic(id).name+' · '+(state.cards[id]?'Recalled · ':'')+(due?when(due):'Review'));
        button(line,'small-btn','Recall',()=>rebuildSession('cardMistake',[id],'Flashcard',[],true));
      }
    }
  }
  function lineIcon(owner,shape){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','line-icon');
    path.setAttribute('d',shape==='check'?'M4 12L9.4 17.5 20 6.5':shape==='retry'?
      'M4 10a8 8 0 1 1 1 7M4 4v6h6':'M4 12H20M13 5L20 12 13 19');
    svg.append(path);owner.append(svg);
  }
  // A memory check counts for honest effort, including Again. Merely
  // flipping a card never satisfies a goal or changes an exercise mark.
  function todayCard(today){
    const rated=state.goalCards?.[today];
    if(concept(rated))return {id:rated,done:true};
    const paused=state.sessions.cardGoal;
    if(paused?.day===today&&concept(paused.ids[0])&&currentCard(paused.ids[0]))return {id:paused.ids[0],done:false,reason:'Continue'};
    const daily=state.sessions.daily;
    const pending=state.days.includes(today)?[]:daily?.day===today?
      daily.ids.slice(daily.results.length):skillPlan(today,false).ids;
    return {...window.GoalCard.pick(state,today,topics,pending),done:false};
  }
  function startGoalCard(){
    rebuildSession('cardGoal',[todayCard(day()).id],'One flashcard',[],true);
  }
  function backToToday(){
    try{history.replaceState(null,'','#today');}catch{}
    mode='skills';home();
  }
  function reviewChoice(today){
    const {due:skills}=dueSet(personalDue(today),3);
    return window.NextReview.pick({state,today,current:currentSkill,skills,deck:cardPlan(today),course:reviewCourse(),
      skillName:id=>skillFor(id).name,cardName:id=>cardTopic(id).name});
  }
  // Both launchers use the same validated item, even when the weekly
  // summary was opened from a different tab. Never open a stale suggestion.
  function optionalReview(copy,today,daily){
    const link=button(copy,'goal-extra','',()=>launch(choice));
    const words=add(link,'span','goal-words');
    const reason=add(words,'small');
    const label=add(words,'strong');
    lineIcon(add(link,'span','goal-arrow'),'next');
    let choice;
    function refresh(){
      if(!link.isConnected||today!==day())return;
      choice=reviewChoice(today);
      link.hidden=!choice;
      if(!choice){
        delete link.dataset.review;
        link.removeAttribute('aria-haspopup');
        return;
      }
      reason.textContent='Optional · '+choice.name;
      label.textContent=choice.label;
      link.dataset.review=choice.type;
      if(['example','network'].includes(choice.type))link.setAttribute('aria-haspopup','dialog');
      else link.removeAttribute('aria-haspopup');
      const target=choice;
      return {label:target.label,note:'Optional · '+target.name,go:()=>launch(target)};
    }
    function launch(prior){
      if(!link.isConnected||document.querySelector('dialog[open]'))return;
      if(today!==day())return home();
      refresh();
      if(!choice||choice.type!==prior?.type||choice.name!==prior.name||choice.label!==prior.label||
          choice.item?.id!==prior.item?.id||choice.item?.index!==prior.item?.index||
          choice.item?.day!==prior.item?.day)return;
      const {type,item}=choice;
      if(type==='topic')return openReview(null,item.topics);
      if(type==='case')return openCase(item.mode,item.id,'today');
      if(type==='lab')return openLab(item.id,'today');
      if(type==='example'||type==='network'){
        const activity=type==='example'?window.G12Recall:window.NetworkExplain;
        const refreshAfter=()=>{
          if(!link.isConnected)return;
          if(today!==day())return home();
          reviewList?.();
          refresh();
          (link.hidden?daily:link).focus({preventScroll:true});
        };
        return activity.retry(link,item,{state,save,today:day,add,button,refresh:refreshAfter});
      }
      fromGoalReview=true;
      if(type==='cards')return reviewCards();
      start(type,undefined,true);
    }
    refresh();
    return refresh;
  }
  function goals(today,done,plan){
    const card=todayCard(today);
    const paused=state.sessions.daily;
    const rows=done&&recapRows(today);
    const size=paused?.ids.length||(done?rows?.length??3:plan.ids.length);
    const count=Number(done)+Number(card.done);
    const available=size?2:1;
    const banner=add(app,'section','banner day-goals');
    banner.setAttribute('aria-label','Today’s goals');
    banner.dataset.scene=sceneProgress().choice;
    art(banner,banner.dataset.scene);
    const copy=add(banner,'div','goal-copy');
    const top=add(copy,'div','goal-head');
    add(top,'h2','',count===available?'Day complete!':'Today’s goals');
    const total=add(top,'strong','goal-count',count+' / '+available);
    total.setAttribute('aria-label',count+' of '+available+' goals complete');
    const task=(key,name,detail,complete,next,go)=>{
      const row=button(copy,'goal-row'+(complete?' is-done':next?' is-next':''),'',()=>
        today===day()?go():home());
      row.dataset.goal=key;
      const mark=add(row,'span','goal-icon');
      mark.setAttribute('aria-hidden','true');
      if(complete)lineIcon(mark,'check');
      else art(mark,key==='daily'?'bit-stack':'cards');
      const words=add(row,'span','goal-words');
      add(words,'strong','',name);
      add(words,'small','',detail);
      lineIcon(add(row,'span','goal-arrow'),'next');
      row.setAttribute('aria-label',name+(complete?', complete. ':'. ')+detail);
      return row;
    };
    const missed=rows?rows.filter(row=>!row.correct):[];
    const other=rows&&rows.find(row=>!currentSkill(row.id));
    const left=other||paused?0:missed.filter(row=>!corrected(row)).length;
    const result=paused?'Complete · See results':other?trackName(other.id)+' · View answers':
      left?'Retry '+left+' missed question'+(left===1?'':'s'):
      (missed.length?missed.length+' corrected':rows?rows.length+' / '+rows.length:'Complete')+' · View answers';
    function detail(next){
      if(done)return result;
      if(paused)return (currentSkill(paused.ids[0])?'Continue':'Resume '+trackName(paused.ids[0]))+' · '+paused.results.length+' of '+size+' answered';
      if(!size)return 'Choose a topic to practise or switch course';
      if(followSkills.has(next.ids[0]))return 'Revisit homework Q'+skillFor(next.ids[0]).number+' with new numbers.';
      const name=next.pick!==null?skillFor(next.pick).name+' · Homework review':
        next.focus?skillFor(next.focus.id).name+' · '+next.focus.reason:'';
      const count=size+' short question'+(size===1?'':'s');
      return name?(size<3?count+' · ':'')+name:'Answer '+count;
    }
    const dailyText=detail(plan),title=!size?'Caught up for now':size<3?'Daily practice':'Daily three';
    const daily=task('daily',title,dailyText,done,!done&&!!size,()=>{
      if(!size)return choosePractice();
      if(done){
        if(state.sessions.daily?.results.length===size){
          state.sessions.daily.pos=size;
          return start('daily');
        }
        return openDay(today,left?'fix':'daily');
      }
      start('daily');
    });
    const cardText=c=>c.done?(currentCard(c.id)?'Complete':trackName(Math.floor(c.id/10)*4))+' · View card':
      (c.reason==='From a missed question'?'Review':c.reason)+' · '+cardTopic(c.id).name;
    const memory=task('card','One flashcard',cardText(card),
      card.done,(done||!size)&&!card.done,()=>card.done?openDay(today,'card'):startGoalCard());
    if(count===2){
      dailyReview=left||paused?()=>({label:paused?'See results':'Retry today’s mistakes',
        note:(size<3?'Daily practice':'Daily three')+' · '+dailyText,go:()=>daily.click()}):optionalReview(copy,today,daily);
    }
    // A homework return can reserve a question and change which flashcard
    // is safe to show. Update the two existing labels without moving focus.
    if(!paused&&!done&&size)return ()=>{
      if(!daily.isConnected||today!==day()||state.sessions.daily)return;
      const describe=(row,name,text)=>{
        row.querySelector('.goal-words small').textContent=text;
        row.setAttribute('aria-label',name+'. '+text);
      };
      describe(daily,title,detail(skillPlan(today,false)));
      if(!card.done)describe(memory,'One flashcard',cardText(todayCard(today)));
    };
  }
  function guideStep(){
    if(profiles.cloud&&!state.guide){
      try{if(sessionStorage.getItem(guideKey())==='skip')return null;}catch{}
    }
    return window.FirstSteps.phase(state,location.hash);
  }
  function showGuide(step,focus){
    const title=window.FirstSteps.render(app,{
      add,button,art,terms,step,card:concept(2),known:state.cards[2],paused:state.sessions.daily,
      rate(id,known){
        if(!rateCard(id,known))return profiles.alert('Check the date on this device before rating.');
        state.guide='daily';
        save();home(true);
      },
      start:()=>start('daily'),
      skip(){
        state.guide='skip';
        // Do not consume a new account's import opportunity for a UI preference.
        if(!profiles.cloud||Object.keys(state.cards).length)save();
        else try{sessionStorage.setItem(guideKey(),'skip');}catch{}
        home();
      },
    });
    if(focus){title.tabIndex=-1;title.focus({preventScroll:true});}
  }
  const guideKey=()=>key+':guide:'+profiles.id;
  const trackName=id=>id>=120?'Ch. 4':id>=96?'Ch. 3':id>=60?'G12':id>=24?'Ch. 2':'Ch. 1';
  const profileKey=()=>key+':'+(profiles.cloud?'account':'guest')+':'+profiles.id;
  function openPython(id){
    const dest='#paper-4'+(id?'/'+id:'');
    state.chapter=3;
    if(location.hash!==dest){
      try{history.pushState(null,'',dest);}catch{}
    }
    clear();reset.hidden=true;session=null;homeworkOpen=false;
    document.title='Paper 4 · Python';
    window.OOPPractice.render(app,id,{add,button,storageKey:profileKey(),open:openPython,back:()=>{
      try{history.replaceState(null,'','#g12');}catch{}
      mode='skills';home();
    }});
  }
  function chooseChapter(number){
    if(number>=2&&networks.labelFor(number))state.chapter=number;else delete state.chapter;
    if(state.guide==='daily')delete state.guide;
    // The first cloud write ends the offer to import work from another
    // browser. Keep a new account's choice in browser history until activity.
    const browsing=profiles.cloud&&profiles.peek?.()==null;
    if(persistent&&!browsing)save();
    mode=mode==='cards'?'cards':'skills';
    const chapter=networks.hashFor(number);
    const hash=mode==='cards'?'#flashcards':browsing?chapter:'#today';
    const entry=browsing&&mode==='cards'?{browseChapter:number}:null;
    try{history.replaceState(entry,'',hash);}catch{}
    home();
    app.querySelector('.chapter-select')?.focus({preventScroll:true});
  }
  function checkInWeek(today,available){
    window.GoalWeek.render(app,{today,days:state.days,cardDays:cardDays(),openDay,scenes:sceneAccess,openWeek});
    if(profiles.cloud)window.WeeklyGoal?.mount(app.querySelector('.goal-week'),{
      today,state,topics,add,button,openDay,home,lineIcon,available,
      begin(catchUp){
        // Never replace a paused Daily three or store a catch-up under a
        // previous date. The receipt for that date is separate from practice.
        slot='catchUp';
        session={catchUp,day:today,title:catchUp.title,cards:true,ids:[catchUp.card],pos:0,results:[],optional:true};
        show();
      }
    });
  }
  function home(focus=false){
    clear();session=null;homeworkOpen=false;fromGoalReview=false;
    earnedNow=null;
    const today=day(),done=state.days.includes(today);
    renderedDay=today;
    const rows=reviewRows();
    const planToday=prepareToday(today,done);
    if(state.guide==='daily'&&!state.sessions.daily&&!window.FirstSteps.phase(state,'#today'))delete state.guide;
    const step=guideStep();
    reset.hidden=!!step||!!profiles.cloud||!state.days.length&&!Object.keys(state.tries).length&&!Object.keys(state.sessions).length&&
      !Object.keys(state.cards).length&&!rows.length&&!state.followUps&&!state.hwRetry&&!state.warmupMisses&&
      !state.reasoning&&!state.reasoningPending&&!state.labs&&!state.g12Recall&&!state.networkChecks&&!state.studio?.plays?.length&&!state.topicRounds;
    const heading=add(app,'div','intro'+(step?' first-intro':''));
    networks.heading(heading,state,{add,button,count,choose:chooseChapter,lineIcon});
    if(step)heading.querySelector('h1').textContent='Your first lesson';
    document.title=networks.labelFor(state.chapter)+' · CS Learning';
    if(step){
      showGuide(step,focus===true);
      if(profiles.cloud&&window.WeeklyGoal)checkInWeek(today,true);
      homeworkEntry();
      bankLink(app,'today');
      return;
    }
    const refreshPlan=goals(today,done,planToday);
    const signedWeek=profiles.cloud&&window.WeeklyGoal;
    if(signedWeek)checkInWeek(today,done||state.sessions.daily?.ids.length||planToday?.ids.length);
    if(state.chapter!==3||profiles.cloud||window.G12Homework)homeworkEntry(refreshPlan);
    if(state.chapter===3)window.OOPPractice?.tile(app,{add,button,storageKey:profileKey(),open:openPython});
    if(!signedWeek)checkInWeek(today,true);
    const plan=cardPlan(today);
    const head=add(app,'div','head');
    const choices=add(head,'div','tabs');
    const tabs=[['skills','Practice'],['cards','Flashcards'],['mistakes','Mistakes']];
    const saved=savedItems();
    if(saved.length||mode==='saved'){
      choices.classList.add('has-saved');
      tabs.push(['saved','Saved']);
    }
    for(const [id,name] of tabs){
      const b=button(choices,'',name,()=>{
        const y=window.scrollY;openTab(id);home();
        app.querySelector('.tabs [aria-pressed=true]').focus({preventScroll:true});
        window.scrollTo(0,y);
        // On short screens keep the selected tab and its first result together.
        const list=app.querySelector('.head');
        const room=window.innerHeight-list.getBoundingClientRect().bottom;
        if(room<180)list.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
      });
      b.setAttribute('aria-pressed',mode===id);
      b.dataset.tab=id;
      if(id==='cards'&&(plan.ready.length||plan.paused)){
        b.classList.add('has-cards');
        b.setAttribute('aria-label','Flashcards · Review available');
      }
    }
    if(mode==='saved'){
      const total=add(head,'span','total',saved.length+' saved');
      window.SavedShelf.render(app,{items:saved.map(describeSaved),marks:marks(),open:openSaved,
        update:()=>{total.textContent=savedItems().length+' saved';},
        filter:savedFilter,select:value=>{savedFilter=value;}});
      return;
    }
    if(mode==='mistakes'){
      const work=homeworkIssues(),cards=missedCards();
      const book=window.GuestRecall.book(state,today).map(row=>{
        const retry=state.skillMisses?.[row.id]?.find(m=>(m.via&(4|8))&&!m.corrected);
        if(!retry||row.status==='due')return row;
        // Optional practice can need a retry even after three successful checks.
        // Keep the earned review progress and leave its schedule untouched.
        return {...row,retry:retry.index,status:row.status==='kept'?'extra':row.status};
      });
      const warmups=window.WarmupView.misses(state);
      const decisions=cases.misses(state);
      const experiments=labs.misses(state);
      const authored=studio.misses(state);
      const reviewed=window.ReviewSets.misses(state);
      const n=book.filter(r=>r.status!=='kept'&&!r.corrected).length+work.filter(needsWork).length+
        cards.filter(id=>!state.cards[id]).length+warmups.filter(r=>!r.corrected).length+
        decisions.filter(r=>!r.corrected).length+experiments.filter(r=>!r.correct).length+
        authored.filter(r=>!r.correct).length+reviewed.filter(r=>!r.correct).length+pastMisses();
      const total=add(head,'span','total',n+' to revisit');
      showMistakes(book,work,cards,warmups,decisions,experiments,authored,reviewed,total,n);return;
    }
    const n=topics.reduce((a,_,i)=>a+(currentTopic(i)?count(mode==='skills'?'passed':'cards',i):0),0);
    const total=topics.reduce((a,t,i)=>a+(currentTopic(i)?t[mode].length:0),0);
    const counter=add(head,'span','total',n+' / '+total+' '+(mode==='skills'?'passed':'recalled'));
    if(mode==='cards')return decks(plan);
    bankLink(app,'practice');
    if(state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12)
      window.P3Round?.mount(app,{state,save,today:day});
    if(!state.chapter){
      const activities=cases.options(app,state,today,openCase);
      labs.tile(activities,state,openLab,{add,button});
      studio.tile(activities,state,openStudio,{add,button});
    }
    const grid=document.createElement('section');
    grid.className='grid';
    if(state.chapter===2)reviewList=window.NetworkExplain.picker(app,{state,save,today:day,add,button,total:counter,quick:grid,
      changed:()=>dailyReview?.()});
    app.append(grid);
    const pausedFocus=pendingTopic();
    topicList(grid,(topic,i)=>{
      const k='skills-'+i;
      const key=pausedFocus?.topic===i&&!state.sessions[k]?'focus':k;
      const b=button(grid,'unit','',()=>start(key,i));
      const score=count('passed',i);
      const size=topic.skills.length;
      if(score===size)lineIcon(add(b,'span','number done'),'check');
      else if(i>=21)sketch(b,i);
      else add(b,'span','number',String(i<6?i+1:i>=15?i-2:i-5).padStart(2,'0'));
      const detail=add(b,'span','detail');
      add(detail,'strong','',i>=15?topic.name.split(' · ').at(-1):topic.name);
      const row=add(detail,'span','sub');
      const line=add(row,'span','line');
      for(let j=0;j<size;j++)add(line,'i',state.passed[4*i+j]?'ok':'');
      const secure=topic.skills.filter((_,j)=>mastered(i*4+j)).length;
      add(row,'span','',state.sessions[key]?'Resume':secure===size?'Practise again':
        secure?secure+' mastered':score+' / '+size);
      add(b,'span','arrow','›').setAttribute('aria-hidden','true');
    });
    const retired=topics.flatMap((topic,i)=>currentTopic(i)?topic.skills.map((_,j)=>4*i+j):[]).filter(mastered);
    if(retired.length){
      const section=add(app,'details','mastered-skills');
      add(section,'summary','','Mastered skills · '+retired.length);
      add(section,'p','','These skills have left mixed practice. Choose one to try it again.');
      for(const id of retired){
        button(section,'small-btn',skillFor(id).name,()=>{
          // Keep any paused rounds intact. Only a checked response affects this skill.
          slot='chosen';
          session={day:day(),ids:[id],results:[],title:'Practise again',pos:0,cards:false};
          show();
        });
      }
    }
    const pausedExtra=state.sessions.extra;
    const extraSize=done&&(pausedExtra?.ids.length||skillPlan(today,true).ids.length);
    if(extraSize){
      const source=pausedExtra&&!pausedExtra.ids.every(currentSkill)?networks.roundLabel(pausedExtra.ids):'';
      const extra=button(app,'more-practice',pausedExtra?'Resume extra practice'+(source?' · '+source:''):
        extraSize===3?'Try three mixed questions':'Try '+extraSize+' more question'+(extraSize===1?'':'s'),()=>start('extra'));
      if(state.chapter===2)extra.classList.add('network-mixed');
    }
    if(location.hash==='#practice')review.entry(app,{add,button,open:openReview});
    if(!state.chapter&&profiles.cloud&&location.hash==='#practice')studio.suggest(app,state,openStudio);
  }
  const info=id=>topics[Math.floor(id/4)];
  const skillFor=id=>Number.isInteger(id)?info(id)?.skills[id%4]:followSkills.get(id);
  const reviewRows=()=>window.GuestRecall.queue(state,day());
  const reviewFor=id=>(followSkills.has(id)?followRows():reviewRows()).find(r=>r.id===id);
  function backToSaved(){
    openTab('saved');home();revealBook();
    app.querySelector('[data-tab=saved]')?.focus({preventScroll:true});
  }
  function describeSaved(ref){
    const {kind,id,index}=ref;
    if(kind==='studio')return studio.describe(ref);
    if(kind==='lab')return labs.describe(ref);
    if(kind==='beat'||kind==='exam')return cases.describe(ref);
    if(kind==='warmup')return {ref,kind,type:'Class warm-up',topic:window.WarmupView.title(id),
      prompt:window.Warmup.items[id][index].prompt,action:'Try again'};
    if(kind==='homework'){
      const i=assignment.items.findIndex(q=>q.id===id),item=assignment.items[i];
      const readOnly=latestVersion()&&!assignmentState()?.draft;
      return {ref,kind,type:'Homework Q'+(i+1),topic:item.topic,prompt:item.prompt,
        action:readOnly?'View feedback':'Open in homework'};
    }
    if(kind==='card')return {ref,kind,type:'Flashcard',topic:cardTopic(id).name,prompt:concept(id).front,action:'Recall'};
    const skill=skillFor(id);
    return {ref,kind,type:kind==='follow'?'Follow-up':'Practice',topic:skill.name,
      prompt:skill.items[index].prompt,action:pendingSaved(ref)?'Continue question':'Try again'};
  }
  // Resume a live question instead of revealing its answer in a side round.
  function pendingSaved(ref){
    return Object.keys(state.sessions).find(key=>{
      const round=state.sessions[key];
      if(!round||round.cards||round.results?.length!==round.pos||round.ids?.[round.pos]!==ref.id)return false;
      if(key==='daily'&&round.day!==day())return false;
      return (round.item??round.variants?.[ref.id])===ref.index;
    });
  }
  function openSaved(ref){
    if(ref.kind==='studio')return openStudio('#studio/try/'+ref.id,'saved');
    if(ref.kind==='lab')return openLab(ref.id,'saved');
    if(ref.kind==='beat'||ref.kind==='exam')return openCase(ref.kind,ref.id,'saved');
    if(ref.kind==='warmup')return warmup(ref.id,ref.index,'saved');
    if(ref.kind==='homework')return openHomework(ref.id);
    const cards=ref.kind==='card';
    const key=!cards&&pendingSaved(ref);
    if(key)return start(key);
    // This one-item practice is disposable. It cannot replace a paused lesson,
    // alter a submitted answer or advance a scheduled question.
    slot='saved';
    session={day:day(),ids:[ref.id],results:[],title:'Saved',pos:0,cards,optional:true,item:ref.index};
    show();
  }
  const dueNow=()=>followRows().concat(reviewRows()).filter(r=>r.status==='due');
  function personalDue(today,ready=dueNow()){
    const rows=ready.filter(r=>currentSkill(r.id)&&!mastered(r.id));
    return window.PersonalReview?.order(state,today,rows)??rows;
  }
  // A transfer replaces one review slot. Its coarser practice skill must
  // not appear again in the same round, even with a full review queue.
  function dueSet(rows,limit){
    const work=rows.find(r=>followSkills.has(r.id));
    const regular=rows.filter(r=>Number.isInteger(r.id)&&r.id!==work?.skill).map(r=>r.id);
    return {work,regular,due:work?[work.id,...regular.slice(0,limit-1)]:regular.slice(0,limit)};
  }
  function when(d){
    if(d===null)return '3 reviews passed';
    if(d<=day())return 'Due today';
    if(d===day()+1)return 'Tomorrow';
    return new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  }
  function skillPlan(today,extra,ready=dueNow()){
    // Rank due reviews by age, mistakes and hints. Retain a rotation slot
    // for breadth and never schedule a waiting review early.
    ready=extra?ready.filter(r=>currentSkill(r.id)&&!mastered(r.id)):personalDue(today,ready);
    const rows=reviewRows();
    const {work,regular,due}=dueSet(extra?ready.filter(r=>Number.isInteger(r.id)):ready,extra?0:2);
    const offset=extra?1+(state.tries.bonus||0):0;
    const cycle=state.chapter?networks.cycle(state,today+offset,extra):
      Array.from({length:24},(_,n)=>((today+offset)*3+n)*7%24);
    const active=new Set(rows.filter(r=>r.status!=='kept').map(r=>r.id));
    // Never pad a shorter round with mastered or not-yet-due skills.
    const pool=cycle.filter(id=>!active.has(id));
    const ids=recall.mix(state,pool,today,due,work?.skill);
    if(!extra)for(const id of regular){
      if(ids.length===3)break;
      if(!ids.includes(id)){ids.push(id);due.push(id);}
    }
    let pick=null,number;
    if(!extra&&profiles.cloud&&!state.chapter&&homePaper?.summary?.gaps?.length&&!guideStep()){
      const blocked=new Set(followRows().filter(row=>row.status!=='kept').map(row=>row.skill));
      for(const id of cycle)if(mastered(id))blocked.add(id);
      const planner=window.PaperFocus;
      pick=planner.choose(homePaper.summary,state,today,ids,due,blocked);
      if(pick!==null&&!ids.includes(pick))ids[planner.slot(state,ids,due,blocked)]=pick;
    }
    if(!extra&&profiles.cloud&&state.chapter===3&&window.ClassCloud?.g12&&homePaper?.summary){
      const follow=window.G12Focus.pick(homePaper.summary,state,today,ids,due);
      if(follow){ids[follow.slot]=pick=follow.id;number=follow.number;}
    }
    // Both the preview and the live round reserve teacher feedback and
    // scheduled checks before selecting a weak skill from this chapter.
    if(!extra)window.PersonalReview?.personalise({state,today,ids,due,pool,pick,skip:work?.skill});
    const focus=extra||pick!==null||work?null:window.PersonalReview?.focus(state,today,ids);
    return {ids,due,pick,number,focus};
  }
  function rebuildSession(key,ids,title,scheduled=[],cards=false,optional=false,variants,plan){
    if(!ids.length)return choosePractice();
    const paused=state.sessions[key];
    if(key==='single'&&scheduled.length&&paused?.day===day()&&!paused.results.length&&
        paused.scheduled?.includes(ids[0])&&paused.ids[0]===ids[0])return start(key);
    slot=key;
    session=state.sessions[slot]={day:day(),ids,cards,pos:0,results:[],title,scheduled,optional};
    if(key==='daily'&&ids.length<3){
      session.target=ids.length;
      session.title='Daily practice';
    }
    // Keep the reason in this view only. Session sync keeps ordinary IDs.
    if(plan?.focus)personalPicks.set(session,plan.focus);
    if(plan&&plan.pick!==null)teacherPicks.set(session,{id:plan.pick,number:plan.number,returnedDay:homePaper?.summary?.returnedDay});
    if(variants)session.variants=variants;
    save();show();
  }
  async function startDaily(today,paused){
    const programming=state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12;
    const page=programming?(homePaper??={}):homePaper;
    if(page?.starting)return;
    if(programming){
      page.summary=null;
      page.pending=window.ClassCloud.g12Work().overview().then(summary=>{page.summary=summary;});
    }
    // Reuse the masked summary already requested for Today. A slow or
    // unavailable school connection must not hold up the daily lesson.
    if(page?.pending&&(programming||!state.chapter&&!guideStep())){
      page.starting=true;
      const launch=app.querySelector('[data-goal="daily"]');
      launch?.setAttribute('aria-busy','true');
      let timer;
      try{
        await Promise.race([page.pending,new Promise(resolve=>{timer=setTimeout(resolve,800);})]);
      }catch{/* The ordinary plan remains available. */}
      finally{
        clearTimeout(timer);page.starting=false;
        launch?.removeAttribute('aria-busy');
      }
      if(homePaper!==page||(paused?state.sessions.daily!==paused:state.sessions.daily)||today!==day()||document.querySelector('dialog[open]'))return;
    }
    if(paused){
      const match=window.G12Focus.resume(page.summary,paused,today);
      if(match)teacherPicks.set(paused,match);
      else teacherPicks.delete(paused);
      session=paused;slot='daily';show();return;
    }
    const plan=skillPlan(today,false);
    const {ids,due,pick}=plan;
    const variants=pick===null?undefined:{[pick]:window.PaperFocus.example(state,pick,today,skillFor(pick).items.length)};
    rebuildSession('daily',ids,'Daily three',due,false,false,variants,plan);
  }
  function start(key,i,fromToday=false){
    const today=day();
    if(state.sessions[key]){
      const paused=state.sessions[key];
      if(key==='daily'&&paused.day===today&&state.chapter===3&&profiles.cloud&&window.ClassCloud?.g12&&
          paused.ids.some(id=>id>=84&&id<96&&Number.isInteger(paused.variants?.[id])))return startDaily(today,paused);
      session=state.sessions[key];slot=key;
      if(key!=='daily'||session.day===today){show();return;}
      delete state.sessions.daily;
    }
    if(key==='daily'&&guideStep()==='daily'&&!dueNow().length){
      // Apply four-bit groups, then practise place value and colour depth.
      // These are real items with the same marks and history as any other day.
      rebuildSession(key,[2,1,12],'Daily three',[],false,false,{2:1,1:0,12:10});return;
    }
    if(key==='daily')return startDaily(today);
    if(key==='extra'){
      const {ids,due}=skillPlan(today,true);
      rebuildSession(key,ids,'Extra practice',due,false,true);return;
    }
    if(key==='scheduled'){
      const {due:ids}=dueSet(fromToday?personalDue(today):dueNow(),3);
      if(ids.length)rebuildSession(key,ids,'Mistake review',ids);
      else home();
      return;
    }
    const cards=key.startsWith('cards');
    const ids=topics[i][cards?'cards':'skills'].map((_,n)=>(cards?10:4)*i+n);
    const remaining=cards?ids:ids.filter(id=>!mastered(id));
    // A completed topic has a labelled, explicit Practise again action.
    rebuildSession(key,remaining.length?remaining:ids,topics[i].name,[],cards);
  }
  function showMistakes(rows,work,cards,warmups,decisions,experiments,authored,reviewed,total,n){
    const wrap=add(app,'section','mistakes');
    wrap.setAttribute('aria-label','Mistake reviews');
    const batch=dueSet(dueNow(),3).due,paused=state.sessions.scheduled;
    if(paused||batch.length>1){
      const top=add(wrap,'div','review-batch');
      const text=add(top,'div');
      add(text,'strong','',paused?'Continue your review':'Ready to review');
      add(text,'small','','Fresh questions · Try from memory');
      button(top,'small-btn',paused?'Continue':'Review '+batch.length,()=>start('scheduled'));
    }
    paperMistakes(wrap,total,n);
    if(pastMisses())bankLink(wrap,'mistakes');
    personalIssues(wrap,work,cards);
    review.mistakes(wrap,reviewed,{add,button,open:openReview});
    cases.mistakes(wrap,decisions,openCase);
    labs.mistakes(wrap,experiments,openLab,{add,button});
    studio.mistakes(wrap,authored,openStudio,{add,button});
    if(warmups.length){
      const group=add(wrap,'details','book-group warmup-misses');
      const pending=warmups.filter(row=>!row.corrected).length;
      group.open=pending>0;
      add(group,'summary','',pending?'Class warm-ups · '+pending+' to retry':'Class warm-ups · All corrected');
      for(const {q,variant,corrected} of warmups){
        const row=add(group,'article','mistake');
        const line=add(row,'div','book-line'),copy=add(line,'div');
        add(copy,'strong','',window.WarmupView.title(q));
        add(copy,'span','book-date','Example '+(variant+1)+(corrected?' · Corrected':''));
        button(line,'small-btn','Retry',()=>warmup(q,variant,'mistakes'));
      }
    }
    if(!rows.length){
      if(work.length||cards.length||warmups.length||decisions.length||experiments.length||authored.length||reviewed.length||pastMisses())return;
      const empty=add(wrap,'div','empty-book');
      if(window.ClassCloud?.g12||window.G12Recall?.pending(state).length||window.NetworkExplain.pending(state).length)empty.hidden=true;
      art(empty,'sprout');
      add(empty,'strong','','No mistakes to review');
      add(empty,'p','','Missed homework, daily and practice questions appear here, along with cards you rate Again.');
      return;
    }
    const header=add(wrap,'div','book-intro');
    add(header,'h2','','Daily three & practice');
    add(header,'p','','Pass fresh questions after 1, 3 and 7 days. A hint keeps your progress and brings the skill back tomorrow.');
    const groups={due:'Ready now',waiting:'Coming up',extra:'Extra practice',kept:'Reviewed three times'};
    for(const [status,title] of Object.entries(groups)){
      const items=rows.filter(r=>r.status===status);
      if(!items.length)continue;
      add(wrap,'h3','book-title',title);
      for(const r of items){
        const skill=skillFor(r.id);
        const misses=(state.skillMisses?.[r.id]||[]).filter(m=>skill.items[m?.index]);
        // Bring across a known original miss from a pre-profile session.
        const source=state.reviews?.[r.id]?.sourceItem;
        if(skill.items[source]&&!misses.some(m=>m.index===source))misses.push({index:source});
        const row=add(wrap,'article','mistake');
        row.dataset.skill=r.id;
        const line=add(row,'div','book-line');
        const copy=add(line,'div');
        add(copy,'strong','',skill.name);
        const origin=misses.reduce((bits,m)=>bits|m.via,0);
        const labels=['Daily three','Practice','Extra practice','Friend challenge'].filter((_,i)=>origin&(1<<i));
        if(labels.length)add(copy,'span','book-origin',labels.join(' · '));
        if(status==='extra'&&r.stage!==3)add(copy,'span','book-date',r.corrected?'Corrected':r.retry!==undefined?'Try this one again':'Not scheduled');
        else window.ReviewProgress.steps(copy,r,when);
        const b=button(line,'small-btn',status==='due'?'Review':r.retry!==undefined?'Retry':'Practise',()=>{
          if(r.retry!==undefined)return rebuildSession('single',[r.id],'Retry',[],false,true,{[r.id]:r.retry});
          const scheduled=status==='due';
          if(scheduled&&!dueNow().some(x=>x.id===r.id)){home();return;}
          rebuildSession('single',[r.id],scheduled?'Mistake review':'Extra practice',scheduled?[r.id]:[],false,!scheduled);
        });
        b.setAttribute('aria-label',b.textContent+' · '+skill.name);
        if(misses.length)missedExamples(row,r.id,misses);
      }
    }
  }
  function missedExamples(row,id,misses,label){
    const reveal=add(row,'details');
    const count=misses.length;
    add(reveal,'summary','',label||(count===1?'Missed question':count+' missed questions'));
    for(const m of misses){
      const old=skillFor(id).items[m.index],example=add(reveal,'section','original-miss');
      terms(add(example,'p'),old.prompt);
      const actions=add(example,'div','book-line');
      button(actions,'small-btn',m.corrected?'Retry · Corrected':'Retry this question',()=>{
        rebuildSession('single',[id],'Retry',[],false,true,{[id]:m.index});
      });
      const solution=add(example,'details');
      add(solution,'summary','','Show solution');
      window.ExamLayout.answer(add(solution,'strong','',coach.display(old,old.answer)),old);
      terms(add(solution,'p','solution'),old.explanation);
      quickCheck(solution,id,m.index,m.repair);
    }
  }
  function quickCheck(host,id,index,repair){
    const check=skillFor(id).items[index].check;
    if(check)coach.step(host,check,{add,button,terms});
    else if(Number.isInteger(id))coach.revisit(host,id,index,repair,{add,button});
  }
  function returnToBook(id){
    openTab('mistakes');home();
    const b=app.querySelector('.mistake[data-skill="'+id+'"] button');
    const group=b?.closest('.book-group');
    if(group)group.open=true;
    if(b){b.focus({preventScroll:true});b.closest('article').scrollIntoView({block:'center'});}
  }
  function prepareToday(today,done){
    const s=state.sessions;
    for(const p of Object.values(s)){
      if(p?.title==='Review'&&!p.cards&&p.optional===undefined)p.optional=true;
    }
    if(s.daily&&s.daily.day!==today)delete s.daily;
    // Before this release a second round reused the daily slot.
    if(done&&s.daily&&s.daily.results.length<s.daily.ids.length&&!s.extra){
      s.extra=s.daily;s.extra.title='Extra practice';s.extra.optional=true;delete s.daily;
    }
    if(s.scheduled&&s.scheduled.day!==today)delete s.scheduled;
    if(s.review&&s.review.day!==today)delete s.review;
    if(s.extra&&s.extra.day!==today)delete s.extra;
    if(s.cardReview&&s.cardReview.day!==today)delete s.cardReview;
    if(!done&&!s.daily)return skillPlan(today,false);
  }
  function show(){
    clear();reset.hidden=true;
    const panel=add(app,'section','lesson');
    const top=add(panel,'div','session');
    const fromBook=slot==='cardMistake'||slot==='single';
    const fromDeck=!session.catchUp&&!fromGoalReview&&((session.cards&&slot!=='cardGoal')||slot==='apply');
    const peer=slot==='challenge';
    const saved=slot==='saved';
    button(top,'exit',saved?'‹ Saved':fromBook?'‹ Mistakes':fromDeck?'‹ Flashcards':'‹ Home',
      saved?backToSaved:peer?leaveChallenge:fromBook?backToMistakes:fromDeck?backToDeck:home);
    add(top,'strong','',session.cards&&!session.catchUp?(slot==='cardReview'?'Card review':'Recall') :session.title);
    const {ids,pos,cards,results}=session;
    add(top,'span','',session.catchUp?(cards?1:Math.min(4,pos+2))+' / 4':(pos+Number(pos<ids.length))+' / '+ids.length);
    const progress=add(panel,'progress');
    progress.max=session.catchUp?4:ids.length;
    progress.value=results.length+Number(!!session.catchUp&&!cards);
    progress.setAttribute('aria-label','Answered');
    if(pos===ids.length){finish(panel);return;}
    const id=ids[pos];
    if(cards)return flashcard(panel,id);
    const skill=skillFor(id),follow=followSkills.has(id);
    const current=reviewFor(id);
    const scheduled=session.scheduled?.includes(id)&&current?.status==='due'&&
      (!follow||session.item===undefined||session.item===current.index);
    if(results.length===pos&&(slot==='single'||slot==='scheduled')&&session.scheduled?.includes(id)&&!scheduled){
      delete state.sessions[slot];save();returnToBook(id);return;
    }
    const question=add(panel,'article',peer?'question challenge-question':'question');
    const kicker=add(question,'div','question-kicker');
    const subject=Number.isInteger(id)&&id>=24?info(id).name:skill.name;
    const origin=slot==='daily'&&teacherPicks.get(session);
    const focus=slot==='daily'&&personalPicks.get(session);
    const note=origin?.id===id&&origin.number?' · Homework Q'+origin.number:'';
    add(kicker,'div','eyebrow',(session.title===subject?'Choose one answer':subject)+note);
    if(id>=84&&id<96)question.classList.add('program-question');
    // An unanswered item from an older client has unknown hint history.
    // Start tracking explicitly only for a newly assigned prompt.
    const assessed=!session.catchUp&&!follow&&!peer&&!saved&&slot!=='apply'&&session.title!=='Retry'&&session.title!=='Review';
    if(session.item===undefined&&(scheduled||slot==='daily'||assessed))session.hintUsed=false;
    if(session.item===undefined&&session.variants?.[id]!==undefined)session.item=session.variants[id];
    if(follow&&session.item===undefined){
      session.item=current.index;
      session.variants??={};
      session.variants[id]=session.item;
      save();
    }
    if(!Number.isSafeInteger(session.item)||!skill.items[session.item]){
      const size=skill.items.length;
      session.item=window.GuestRecall.pick(state,id,day(),size);
      save();
    }
    const index=session.item;
    const item=skill.items[index];
    const choice=item.format==='choice';
    marks().mount(kicker,savedRef(id,index));
    const pendingHint=state.reviewHints?.[id];
    if(scheduled&&pendingHint?.day===day()&&pendingHint.index===index)session.hintUsed=true;
    terms(add(question,'h2'),item.prompt);
    function feedback(answer,code){
      question.querySelector('.review-context')?.remove();
      const right=results[pos],block=add(question,'div','feedback '+(right?'yes':'no'));
      if(choice)networks.explain(block,item,answer,right,session.hintUsed,{add,button,terms});
      else if(right||follow||!coach.feedback(block,{id,index,item,answer,code},{add,button,terms})){
        window.ExamLayout.answer(add(block,'strong','',right?(session.hintUsed?'Correct with a hint':'Correct'):'The answer is '+item.answer+(item.format==='denary'&&item.unit&&item.unit!=='denary'?' '+item.unit:'')),item);
        terms(add(block,'p'),item.explanation);
      }
      const existing=reviewFor(id);
      if(assessed&&right&&session.hintUsed===false){
        const n=recall.wins(state,id).length;
        if(n)add(block,'small','review-note mastery-note',n===recall.target?
          'Mastered · This skill leaves mixed practice. You can still choose it yourself.':
          n+' / '+recall.target+' different questions correct without hints');
      }
      if(peer){
        if(!right)add(block,'small','review-note',persistent?'Added to Mistakes · Your score stays private.':'Practice only · No profile saved');
        if(right){
          const reply=button(question,'primary','Challenge them back',()=>window.ChallengePicker.open({topics,skill:id,exclude:index,terms}));
          reply.setAttribute('aria-haspopup','dialog');
          button(question,'exit challenge-home','Back to today',leaveChallenge);
          reply.focus();
        }else{
          button(question,'primary','Try another question',()=>{
            const choices=window.PeerQuestion.options(topics,id,index);
            const next=window.PeerQuestion.get(topics,id,choices[Math.floor(Math.random()*choices.length)],0);
            if(!next)return leaveChallenge();
            try{history.replaceState(history.state,'',new URL(window.PeerQuestion.url(next)).hash);}catch{return leaveChallenge();}
            openChallenge();
          }).focus();
          button(question,'exit challenge-home','Back to today',leaveChallenge);
        }
        return;
      }
      if(existing&&session.reviewed){
        window.ReviewProgress.result(block,existing,{right,when,follow,used:session.hintUsed});
      }else if(existing){
        const note=session.optional?'Extra practice · Schedule unchanged':existing.due===null?'3 reviews passed':
          existing.status==='due'?'Your scheduled review is still due.':'Next review · '+when(existing.due);
        add(block,'small','review-note',note+(follow?' · Homework unchanged':''));
      }
      const b=button(question,'primary',saved?'Back to saved':slot==='single'?'Back to mistakes':slot==='apply'?(fromGoalReview?'Back to today':'Back to flashcards'):pos===ids.length-1?'See results':'Continue',saved?backToSaved:advance);
      if(!session.catchUp&&right&&!follow&&!(slot==='daily'&&state.guide==='daily'))offerChallenge(question,id,index);
      if(right||follow)b.focus();
      else{
        // Keep the comparison in view. Focusing Continue could scroll the
        // answer and the optional check off the top of a small screen.
        block.tabIndex=-1;block.focus({preventScroll:true});
        block.scrollIntoView({block:'nearest'});
      }
    }
    if(results.length>pos){
      // An old session may have no coaching record. Never reconstruct or
      // imply a previous answer from a stored category.
      const savedMiss=state.skillMisses?.[id]?.find(m=>m?.index===index&&!m.corrected);
      feedback(undefined,savedMiss?.repair);return;
    }
    if(peer)add(question,'span','review-context','One question · No result is sent back.');
    else if(follow)add(question,'span','review-context',scheduled?'New question · Your submission stays unchanged':'Practice only · Schedule unchanged');
    else if(focus?.id===id)add(question,'span','review-context',focus.reason+' · Try from memory');
    else if(scheduled)add(question,'span','review-context','Scheduled review · Try from memory');
    else if(origin?.id===id)add(question,'span','review-context',origin.number?
      'A new example on the same topic. Your homework mark stays the same.':'Your teacher recommended this skill after Week 1.');
    else if(slot==='focus'&&!sceneProgress().earned.includes('coast'))add(question,'span','review-context','Finish this topic to unlock Paper boat.');
    else if(session.optional)add(question,'span','review-context','Extra practice · Schedule unchanged');
    const form=add(question,'form');
    let a;
    if(choice){
      a=networks.choices(form,item,add).querySelector('input');
    }else{
      window.ExamLayout.working(form,item);
      const field=add(form,'label','field');
      a=add(field,'input');a.name='answer';a.maxLength=32;
      a.autocomplete='off';a.setAttribute('autocorrect','off');a.autocapitalize='off';a.spellcheck=false;
      a.setAttribute('aria-label','Your answer');
      a.placeholder='Your answer';
      if(item.format==='binary')window.ExamLayout.input(a,item.answer.length);
      if(item.unit)add(field,'span','',item.unit);
    }
    const msg=add(form,'p','error');msg.setAttribute('role','alert');
    const hint=add(form,'details');
    const hintLabel=add(hint,'summary','',peer?'Your friend’s hint':session.hintUsed?'Hint used':'Hint');
    terms(add(hint,'p'),peer?session.peerHint:item.hint);
    const markHint=()=>{
      if(!form.isConnected||session.hintUsed)return;
      session.hintUsed=true;
      // The same pending review may be reopened from Daily three or the
      // book, even if another skill has since occupied the single slot.
      if(scheduled)(state.reviewHints??={})[id]={day:day(),index};
      if(!peer){hintLabel.textContent='Hint used';save();}
    };
    hintLabel.addEventListener('click',()=>{if(!hint.open)markHint();});
    hint.addEventListener('toggle',()=>{if(hint.open)markHint();});
    const submit=add(form,'button','primary','Check answer');
    submit.type='submit';
    if(choice){
      submit.disabled=true;
      form.onchange=()=>{submit.disabled=!form.querySelector('input:checked');msg.textContent='';};
    }
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.isConnected)return;
      let correct,answer;
      try{answer=choice?networks.read(form,item):coach.normalise(item,a.value);correct=matches(item,answer);}
      catch(e){msg.textContent=e.message;a.focus();return;}
      const code=correct||follow?undefined:coach.match(id,index,answer);
      const today=day();
      if(session.catchUp&&session.day!==today){
        msg.textContent='A new day has started. Check your week on Today.';
        button(msg,'exit','Back to today',home);return;
      }
      if(slot==='daily'&&session.day!==today){
        msg.textContent='A new day has started. Open today’s three to check in.';
        button(msg,'exit','Start today’s three',()=>{delete state.sessions.daily;save();start('daily');});
        return;
      }
      if(hint.open)markHint();
      const prior=sceneProgress();
      if(follow){
        if(!window.GuestFollowUp.record(state,id,index,today,correct,!!scheduled,session.hintUsed)){
          msg.textContent='This review has changed. Return home to see the current plan.';return;
        }
      }else{
        if(scheduled&&reviewFor(id)?.status!=='due'){home();return;}
        if(assessed)recall.assess(state,id,index,correct,session.hintUsed);
        state.recent[id]=index;
        state.tries[id]=(state.tries[id]||0)+1;
        window.GuestRecall.remember(state,id,index,correct,peer?8:slot==='daily'?1:session.optional?4:2,code);
        if(!session.optional){
          window.GuestRecall.record(state,id,index,today,correct,!!scheduled,session.hintUsed);
          if(correct)state.passed[id]=true;
        }
      }
      if(scheduled){
        session.reviewed=true;
        if(state.reviewHints)delete state.reviewHints[id];
      }
      const daily=slot==='daily'||session.catchUp?.target===today;
      if(daily){
        session.history??=[];
        session.history[pos]={id,index,correct,scheduled:!!scheduled};
        if(!pos&&session.target)session.history[pos].total=session.target;
        if(typeof session.hintUsed==='boolean')session.history[pos].hintUsed=session.hintUsed;
      }
      if(slot!=='daily'&&!follow&&!peer&&Number.isInteger(id))(session.variants??={})[id]=index;
      results.push(correct);
      progress.value=results.length+Number(!!session.catchUp);
      if(results.length===ids.length){
        if(daily&&!state.days.includes(today)){
          state.days=[...state.days,today].slice(-90);
          trimRecaps();
          if(session.history.filter(Boolean).length===ids.length)state.logs[today]=session.history;
        }
        if(slot==='extra')state.tries.bonus=(state.tries.bonus||0)+1;
      }
      rememberScenes(prior);
      save();form.remove();feedback(answer,code);
      if(session.catchUp&&results.length===3)window.WeeklyGoal.complete(session.catchUp);
    };
    if(!choice&&matchMedia('(pointer:fine)').matches)a.focus({preventScroll:true});
  }
  function advance(){
    if(session.catchUp&&session.cards){
      const {catchUp}=session;
      if(catchUp.today!==day()||!session.results.length)return home();
      session={catchUp,day:catchUp.today,title:catchUp.title,ids:catchUp.ids,variants:catchUp.variants,
        cards:false,pos:0,results:[],optional:true};
      save();show();return;
    }
    if(slot==='apply'){
      delete state.sessions.apply;save();
      return fromGoalReview?backToToday():backToDeck();
    }
    if(slot==='single'){
      const id=session.ids[0];delete state.sessions.single;save();returnToBook(id);return;
    }
    session.pos++;delete session.item;delete session.hintUsed;delete session.reviewed;save();show();
  }
  function finish(panel){
    const {ids,results,cards}=session;
    if(session.catchUp){
      const end=add(panel,'article','end');
      art(end,'summit');
      add(end,'h2','',session.title+' · Complete');
      add(end,'p','',results.filter(Boolean).length+' of 3 correct · Flashcard reviewed');
      window.WeeklyGoal.result(end,session.catchUp,{add,button,home});
      return;
    }
    const unlock=slot==='daily'&&state.guide==='daily'&&state.days.length===1&&
      ids.every(id=>Number.isInteger(session.variants?.[id]))&&!assignmentState()?.draft&&!latestVersion();
    if(slot==='daily'&&state.guide==='daily')delete state.guide;
    const missed=ids.filter((_,i)=>!results[i]);
    delete state.sessions[slot];save();
    const end=add(panel,'article','end');rewardPicture(end,missed.length?'sprout':'summit');
    if(slot==='cardGoal'){
      const done=state.days.includes(day());
      add(end,'h2','',done?'Both goals complete!':'Flashcard complete');
      const size=state.sessions.daily?.ids.length||skillPlan(day(),false).ids.length;
      add(end,'p','',(done?'2 / 2 goals':size?'1 / 2 goals':'1 / 1 goal')+' · '+
        (missed.length?'Try this card again tomorrow.':'You recalled the idea.'));
      if(!done&&size)button(end,'primary',(state.sessions.daily?'Resume':'Start')+
        (size<3?' daily practice':' daily three'),()=>start('daily'));
      if(!done||!offerDailyFix(end))button(end,done?'primary':'exit','Back to today',home);
      return;
    }
    if(cards)return cardFinish(end,ids,missed);
    const run=window.GoalWeek.streak(day(),state.days,cardDays());
    const runLabel=run>=90?'90+ day streak':run+'-day streak';
    add(end,'h2',unlock?'unlocked':'',unlock?'Weekly review unlocked!':
      slot==='daily'&&todayCard(day()).done?'Both goals complete!':missed.length?'Round complete':'All correct');
    add(end,'p','',ids.length-missed.length+' of '+ids.length+' correct'+
      (slot==='daily'?' · '+runLabel:session.optional?' · Schedule unchanged':''));
    const pick=teacherPicks.get(session);
    if(slot==='daily'&&pick&&results[ids.indexOf(pick.id)])paperCheck(end,pick.id,pick.returnedDay,'finish');
    if(slot==='daily'&&!pick){
      const focus=personalPicks.get(session);
      const item=session.history?.find(row=>row?.correct&&Number.isInteger(row.id)&&(focus?row.id===focus.id:row.scheduled));
      if(item&&typeof item.hintUsed==='boolean'){
        const box=add(end,'div','paper-check check-finish'+(item.hintUsed?'':' checked'));
        add(box,'strong','',skillFor(item.id).name);
        const due=item.scheduled&&reviewFor(item.id)?.due;
        const next=Number.isInteger(due)?' · Next review '+nextDate(due):'';
        add(box,'span','',(item.hintUsed?'Correct with a hint':'Recalled without a hint')+next);
      }
    }
    if(unlock){
      const d=session.day;
      add(end,'p','','You can now tap a date on your home page to review your answers.');
      if(!offerDailyFix(end))button(end,'primary','Review my answers',()=>openDay(d,'daily',{fromResults:true}));
    }
    // Put the next lesson before the optional rating and authoring tools
    // in both visual order and keyboard navigation.
    if(!unlock)roundActions(end,missed);
    const activity=slot==='daily'?'daily':'practice';
    const ratingId=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    // These ratings are anonymous, so a test entry could never be separated
    // from genuine class feedback once submitted.
    if(!window.ClassCloud?.previewStudent)window.RoundRating.mount(end,{activity,cloud:!!window.ClassCloud,submit:async(stars,comment)=>{
      if(window.ClassCloud)return window.ClassCloud.rate(ratingId,activity,stars,comment);
      const original=state.ratings||[];
      const date=new Date(day()*86400000).toISOString().slice(0,10);
      state.ratings=[...original,{id:ratingId,activity,day:date,stars,comment}].slice(-60);
      if(!save()){state.ratings=original;throw Error();}
    }});
    if(!ids.some(id=>Number.isInteger(id)&&id>=24)){
      const completed=window.StudioRound.items(topics,{...session,slot});
      window.StudioRound.mount(end,completed,{
        edit:r=>studioFromRound('#studio/improve/'+r.skill+'/'+r.index),
        create:r=>studioFromRound(r?'#studio/build/'+Math.floor(r.skill/4):'#studio')
      });
      if(profiles.cloud)queueMicrotask(()=>studio.suggest(end,state,studioFromRound,completed.map(r=>r.skill)));
    }
  }
  // Once both goals are done, offer an optional correction of the actual
  // misses. Keep results and any unfinished rating mounted behind the dialog.
  function offerDailyFix(end){
    const d=day();
    if(!persistent||d!==session.day||state.sessions.daily||!todayCard(d).done||!state.days.includes(d))return false;
    const rows=recapRows(d);
    if(!rows||rows.some(r=>!currentSkill(r.id)))return false;
    const missed=rows.filter(r=>!r.correct);
    const left=()=>missed.filter(r=>!corrected(r)).length;
    if(!left())return false;
    const box=add(end,'div','end-fix');
    const message=add(box,'div','end-fix-note');
    message.setAttribute('role','status');
    const retry=button(box,'primary','',()=>{
      if(day()!==d||!left())return home();
      openDay(d,'fix',{fromResults:true,onReturn(){
        if(box.isConnected)refresh();
      }});
    });
    const back=button(box,'exit','Back to today',home);
    function refresh(){
      const n=left();
      const count=missed.length-n;
      message.textContent=count?count+' of '+missed.length+' corrected · Original score kept':'Optional · Your score stays the same';
      retry.textContent=n?'Retry '+n+' missed question'+(n===1?'':'s'):'Back to today';
      retry.setAttribute('aria-haspopup',n?'dialog':'false');
      back.hidden=!n;
    }
    refresh();
    return true;
  }
  function roundActions(end,missed){
    if(session.optional){
      button(end,'primary',fromGoalReview?'Back to today':'Back to practice',home);return;
    }
    if(missed.length){
      const follow=add(end,'div','end-reviews');
      for(const id of missed){
        const item=reviewFor(id);
        if(!item)continue;
        const row=add(follow,'div');
        add(row,'strong','',skillFor(id).name);
        add(row,'span','',when(item.due));
      }
    }
    if(slot==='daily'&&!todayCard(day()).done){
      button(end,'primary','Next · One flashcard',startGoalCard);
      button(end,'exit','Back to today',home);
      return;
    }
    if(slot==='daily'&&missed.length&&offerDailyFix(end))return;
    if(slot==='focus'){
      const outstanding=missed.filter(id=>!state.passed[id]);
      if(outstanding.length)button(end,'primary','Try '+outstanding.length+' more',()=>{
        rebuildSession('focus',outstanding,session.title);
      });
      button(end,outstanding.length?'exit':'primary','Back to today',home);
      return;
    }
    if(!missed.length&&slot.startsWith('skills-')&&session.ids[0]>=24&&session.ids[0]<60){
      window.NetworkExplain.offer(end,{state,save,today:day,add,button},Math.floor(session.ids[0]/4));
      button(end,'exit','Back to practice',home);
      return;
    }
    if(missed.length)button(end,'primary','Practise '+missed.length+' now',()=>{
      const k=slot==='daily'||slot==='scheduled'||slot==='extra'?'review':slot;
      // Reuse only the homework follow-up identifiers. A quick review of a
      // regular skill should ask a fresh question. Exact retries live in Mistakes.
      const frozen=Object.fromEntries(missed.filter(id=>followSkills.has(id)&&session.variants?.[id]!==undefined)
        .map(id=>[id,session.variants[id]]));
      rebuildSession(k,missed,'Review',[],false,true,frozen);
    });
    button(end,missed.length?'exit':'primary',fromGoalReview?'Back to today':'Back to practice',home);
  }
  function matches(q,answer){
    return ['binary','hex','letter','choice'].includes(q.format)?answer===q.answer:Number(answer)===Number(q.answer);
  }
  function check(q,raw){
    return matches(q,q.format==='choice'?raw:coach.normalise(q,raw));
  }
  async function init(){
    try{
      if(boardPath()){
        previewOnly=true;topics=[];route();return;
      }
      const offline=document.getElementById('offline-bank');
      if(offline)topics=JSON.parse(offline.textContent).topics;
      else{
        const res=await fetch('./bank.json?v=22a9bd79f9af');
        if(!res.ok)throw Error();
        topics=(await res.json()).topics;
      }
      window.StudioCodes.useBank(topics);
      topics=topics.concat(networks.topics);
      // A class link may be projected. No account or local profile is
      // opened, even when a class session is present in this browser.
      if(skillPath()){previewOnly=true;route();return;}
      const local=window.LocalProfiles;
      persistent=local.open(key);
      if(window.ClassCloud){
        profiles=await window.CloudProgress.open(local,fresh);
        if(profiles.cloud){
          persistent=true;
          storage.textContent='Student account · Sign out on shared devices';
        }
      }else{
        const exportButton=document.createElement('button');
        exportButton.type='button';exportButton.textContent='Download feedback';
        exportButton.onclick=()=>{
          if(!state.ratings?.length){profiles.alert('No session ratings saved for this profile.');return;}
          const url=URL.createObjectURL(new Blob([JSON.stringify({format:'cs-learning-feedback-v1',ratings:state.ratings})],{type:'application/json'}));
          const a=add(document.body,'a');a.href=url;a.download='CS-feedback.json';a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
        };
        document.querySelector('#profiles').append(exportButton);
      }
      if(!persistent)storage.textContent='Practice only · No local storage';
      read();
      if(window.ClassCloud?.g12&&profiles.peek?.()==null)state.chapter=3;
      profiles.onRefresh?.(()=>{
        if(inActivity()||document.querySelector('dialog[open]'))return false;
        const y=window.scrollY;
        state=fresh();read();home();window.scrollTo(0,y);
        return true;
      });
      route();
    }catch{
      topics=null;clear();add(app,'p','loading','Could not open practice. Check your connection.');
      button(app,'primary','Retry',()=>location.reload());
      if(window.ClassCloud?.code)button(app,'exit','Sign out',async()=>{
        const code=window.ClassCloud.code;
        if(window.G12Homework?.hasPending?.(code)&&
          !window.confirm('Signing out will discard unsynced G12 answers in this tab. Sign out anyway?'))return;
        window.G12Homework?.clearPending?.(code);
        await window.ClassCloud.logout('student');location.reload();
      });
    }
  }
  const inActivity=()=>!!(session||homeworkOpen||app.querySelector('.lesson,.first-answer,.oop-space'));
  function route(){
    if(!topics)return;
    document.querySelector('dialog.warmup-panel[open]')?.close();
    if(boardPath()){
      if(!previewOnly){location.reload();return;}
      document.body.classList.add('skill-preview');
      document.title='Topic review · Class board';
      app.replaceChildren();reset.hidden=true;
      const id=/^#topic\/([a-z]+)$/.exec(location.hash)?.[1];
      window.TopicBoard.mount(app,{id,add,button,showList:location.hash==='#topic'});
      return;
    }
    if(previewOnly&&(!skillPath()||!topics.length)){location.reload();return;}
    document.body.classList.toggle('skill-preview',skillPath());
    if(skillPath()){openWarmup(true);return;}
    const bank=/^#past-papers(?:\/(9618_[sw]\d{2}_[1-4][1-3]_q[1-9]\d?))?$/.exec(location.hash);
    if(bank&&window.PastPapers){
      const source=history.state?.bankFrom;
      const chapter=history.state?.bankChapter;
      if(profiles.cloud&&profiles.peek?.()==null&&chapter&&networks.labelFor(chapter)){
        if(chapter===1)delete state.chapter;else state.chapter=chapter;
      }
      return openBank(bank[1],['mistakes','practice'].includes(source)?source:'today');
    }
    const weeklyLink=/^#weekly\/(g11|g12)\/(20\d\d-w(?:[2-9]|[1-4]\d|5[0-3]))$/.exec(location.hash);
    if((location.hash==='#weekly'||weeklyLink)&&window.WeeklyStudent){
      const grade=window.ClassCloud.g12?'g12':'g11';
      if(profiles.cloud)openWeekly(!weeklyLink?null:grade===weeklyLink[1]?weeklyLink[2]:'wrong-class');
      else{
        clear();session=null;reset.hidden=true;homeworkOpen=true;
        const panel=add(app,'section','hw-panel');
        add(panel,'h1','',weeklyLink?weeklyLink[1].toUpperCase()+' · Week '+weeklyLink[2].split('-w')[1]:'Weekly assignments');
        button(panel,'primary','Sign in to open homework',()=>document.getElementById('profile').click());
        button(panel,'exit','‹ Today',()=>leaveHomework(false));
      }
      return;
    }
    if(['#homework','#papers','#g12-homework'].includes(location.hash)||
        location.hash==='#short-answers'&&window.ClassCloud?.g12){
      const g12=window.G12Homework&&(profiles.cloud?window.ClassCloud.g12:location.hash==='#g12-homework');
      const target=g12?'#g12-homework':'#homework';
      // Replace aliases and wrong-grade links in place. Pushing here makes
      // browser Back redirect to the very assignment the student just left.
      if(location.hash!==target)history.replaceState(null,'',target);
      if(g12)openG12();else openPapers();
      return;
    }
    if(location.hash==='#g12-examples'&&window.G12Recall){
      state.chapter=3;mode='skills';home();
      const shelf=app.querySelector('.recall-list');
      if(shelf){
        shelf.open=true;
        shelf.scrollIntoView({block:'start'});
      }
      return;
    }
    if(location.hash==='#g12-flashcards'){
      state.chapter=3;mode='cards';home();
      app.querySelector('.head')?.scrollIntoView({block:'start'});
      return;
    }
    if(window.OOPPractice&&(location.hash==='#paper-4'||location.hash.startsWith('#paper-4/'))){
      openPython(window.OOPTasks.find(t=>location.hash==='#paper-4/'+t.id)?.id);return;
    }
    if(location.hash==='#g12'||location.hash==='#paper-3'){
      state.chapter=3;mode='skills';home();return;
    }
    if(location.hash==='#explain-it'){
      state.chapter=2;mode='skills';home();
      app.querySelector('.head')?.scrollIntoView({block:'start'});
      return;
    }
    const linked=networks.fromHash(location.hash);
    if(linked){
      // Viewing a chapter link alone must never consume an account import.
      if(linked===1)delete state.chapter;else state.chapter=linked;
      mode='skills';home();return;
    }
    if(location.hash==='#review')return openReview();
    if(location.hash.startsWith('#studio')){
      const old=history.state?.studioPage===location.hash?history.state:null;
      openStudio(location.hash,old?.studioSource,old?.studioResult);return;
    }
    if(location.hash.startsWith('#lab')){
      const id=labs.parse(location.hash);
      const previous=history.state?.labTarget===location.hash?history.state:null;
      openLab(id??null,previous?.labFrom,previous?.labView,window.LabLessons.decode(location.hash));return;
    }
    const ref=cases.parse(location.hash);
    if(ref){openCase(ref.mode,ref.id,history.state?.caseFrom||'skills',history.state?.caseDone===location.hash);return;}
    if(/^#(?:beat-the-ai|examiner)/.test(location.hash)){
      openTab('skills');home();revealBook();return;
    }
    if(location.hash.startsWith('#warmup')){openWarmup();return;}
    if(location.hash.startsWith('#challenge')){openChallenge();return;}
    if(location.hash==='#short-answers'){openHomework();return;}
    if(location.hash==='#paper-file'){openPapers(true);return;}
    if(location.hash==='#week'){
      mode='skills';
      try{history.replaceState(history.state,'','#today');}catch{}
      home();
      if(!document.querySelector('dialog[open]'))openWeek();
      return;
    }
    if(location.hash==='#notes'){
      if(!app.querySelector('.loading'))return;
      home();return;
    }
    mode=location.hash==='#flashcards'?'cards':location.hash==='#mistakes'?'mistakes':location.hash==='#saved'?'saved':'skills';
    if(['#flashcards','#practice','#saved','#mistakes'].includes(location.hash)&&profiles.cloud&&profiles.peek?.()==null){
      const chapter=history.state?.browseChapter??(mode==='cards'?history.state?.flashcardChapter:undefined);
      if(chapter>=2&&networks.labelFor(chapter))state.chapter=chapter;
      else if(chapter===1)delete state.chapter;
    }
    home();
    if(mode==='mistakes'||mode==='saved')revealBook();
    if(mode==='cards'||location.hash==='#practice')app.querySelector('.head')?.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',async e=>{
    if(window.WeeklyStudent?.prepareLeave()===false||!window.PaperPack.prepareLeave()){
      if(location.href===e.newURL)history.replaceState(null,'',e.oldURL);
      return;
    }
    // The single-file handout toggles Notes with a CSS fragment. Keep its
    // unfinished question when returning from that overlay.
    if(e.oldURL&&new URL(e.oldURL).hash==='#notes'&&!location.hash)return;
    if(window.G12Homework?.active){
      const ready=await window.G12Homework.prepareLeave();
      if(location.href!==e.newURL)return;
      if(!ready){history.replaceState(null,'','#g12-homework');return;}
    }
    route();
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&topics&&persistent)location.reload();
  });
  window.addEventListener('storage',e=>{
    if(topics&&profiles.cloud&&!window.ClassCloud?.g12&&(!e.key||e.key.startsWith(profileKey()+':paper-v1:'))){
      paperDraft=null;
      if(!inActivity())refreshPapers?.(e.newValue===null);
    }
    if(!topics||!persistent||previewOnly||!profiles.stale(e))return;
    if(inActivity()||document.querySelector('dialog[open]')){profiles.conflict();return;}
    state=fresh();read();home();
  });
  document.addEventListener('visibilitychange',()=>{
    if(topics&&!previewOnly&&!document.hidden&&!inActivity()&&!document.querySelector('dialog[open]')){
      if(renderedDay!==day())home();
      else{refreshPapers?.();refreshWeeks?.(true);window.WeeklyGoal?.refresh();}
    }
  });
  init();
})();
